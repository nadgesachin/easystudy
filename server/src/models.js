import mongoose from 'mongoose';
import { closesAt } from './dates.js';

const { Schema, model } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const text = (max, extra = {}) => ({ type: String, trim: true, maxlength: max, ...extra });

export const DEFAULT_ACTIVITIES = [
  'Recite a short poem to the class',
  'You clean the board today',
  'Tell a funny joke',
  'Teach the class 5 new words and their meanings',
  'Be the class librarian for today',
];
export const DEFAULT_REWARD = '15 minutes of games on Saturday';

/** The first defaults, which were in Hindi. Classes that still have them get the English ones at start, see setup.js. */
export const OLD_ACTIVITIES = [
  'क्लास को एक छोटी कविता सुनाओ',
  'आज बोर्ड साफ़ करने की ज़िम्मेदारी तुम्हारी',
  'एक मज़ेदार चुटकुला सुनाओ',
  '5 नए शब्द और उनके मतलब बताओ',
  'आज के लिए क्लास के लाइब्रेरियन बनो',
];

export const OLD_REWARD = 'शनिवार को 15 मिनट खेल';

export const School = model('School', new Schema({
  name: text(200, { required: true }),
  code: text(40, { required: true, unique: true }),
  block: text(100),
  district: text(40),
  source: text(40, { default: 'manual' }),
  holidays: [{ _id: false, day: String, name: text(60) }],
}, { timestamps: true }));

/** Keys the server made for itself, see setup.js. */
export const Secret = model('Secret', new Schema({ _id: String, value: { type: Schema.Types.Mixed, required: true } }));

/** Things the server remembers about itself, such as the last evening round. */
export const State = model('State', new Schema({ _id: String, at: Date, value: Schema.Types.Mixed }));

// admin: every school. school: the admin teacher of one school. teacher: their own classes.
export const STAFF = ['admin', 'school', 'teacher'];

const user = new Schema({
  name: text(80, { required: true }),
  email: text(160, { required: true, unique: true, lowercase: true }),
  passwordHash: { type: String, required: true },
  role: { type: String, enum: STAFF, required: true },
  school: ref('School', { required() { return this.role === 'school'; } }),
  // Set while the password is one that somebody else has seen, such as from the Excel file.
  mustChangePassword: Boolean,
}, { timestamps: true });
user.index({ school: 1 }, { unique: true, partialFilterExpression: { role: 'school' } });
export const User = model('User', user);

const classRoom = new Schema({
  school: ref('School', { required: true, index: true }),
  grade: text(20, { required: true }),
  section: text(10, { required: true }),
  // The class teacher runs the class. Subject teachers give and check homework in it.
  teacher: ref('User', { index: true }),
  subjects: [{ _id: false, name: text(40, { required: true }), teacher: ref('User') }],
  // Classroom screens connected with a code. They open the panel of this class and nothing else.
  panels: [{ _id: false, key: String, addedAt: Date }],
  goal: {
    target: { type: Number, min: 1, max: 100, default: 80 },
    reward: text(120, { default: DEFAULT_REWARD }),
  },
  activities: { type: [text(120)], default: () => [...DEFAULT_ACTIVITIES] },
  // Days the teacher has said there is no homework for, so parents do not wonder.
  freeDays: [String],
  // Off: the classroom screen says how many children have not finished, never who. The teacher sees the names on the phone.
  panelNames: { type: Boolean, default: false },
  // On: parents may add a photo of the notebook page. The class teacher turns it on, after telling the parents.
  photos: { type: Boolean, default: false },
}, { timestamps: true });
classRoom.index({ school: 1, grade: 1, section: 1 }, { unique: true });
export const ClassRoom = model('ClassRoom', classRoom);

const student = new Schema({
  classroom: ref('ClassRoom', { required: true }),
  name: text(80, { required: true }),
  rollNo: { type: Number, required: true, min: 1, max: 999 },
  // The day the child came to this class. Homework due until then was never theirs. Empty: from the beginning.
  joinedOn: String,
}, { timestamps: true });
student.index({ classroom: 1, rollNo: 1 }, { unique: true });
export const Student = model('Student', student);

export const RELATIONS = ['mother', 'father', 'guardian'];

const parent = new Schema({
  name: text(80, { required: true }),
  relation: { type: String, enum: RELATIONS, required: true },
  students: [ref('Student')],
  invite: { tokenHash: String, expiresAt: Date },
  consentAt: Date,
  // Only the public half of each passkey. Face and fingerprint data stay on the phone.
  passkeys: [{
    _id: false,
    credentialId: String,
    publicKey: Buffer,
    counter: Number,
    transports: [String],
    createdAt: Date,
  }],
  // Phones that asked for the evening reminder.
  push: [{ _id: false, endpoint: String, keys: { p256dh: String, auth: String }, lang: { type: String, enum: ['hi', 'en'] } }],
  remindedOn: String,
}, { timestamps: true });
parent.index({ students: 1 });
parent.index({ 'invite.tokenHash': 1 });
parent.index({ 'passkeys.credentialId': 1 });
parent.index({ 'push.endpoint': 1 });
export const Parent = model('Parent', parent);

export const HomeworkFile = model('HomeworkFile', new Schema({
  classroom: ref('ClassRoom', { required: true }),
  name: text(200),
  mime: String,
  data: Buffer,
}, { timestamps: true }));

const homework = new Schema({
  classroom: ref('ClassRoom', { required: true }),
  subject: text(40, { required: true }),
  title: text(140, { required: true }),
  details: text(2000, { default: '' }),
  assignedOn: { type: String, required: true },
  dueOn: { type: String, required: true },
  // About how long it takes, so that a class never gets too much. Empty when the teacher did not say.
  minutes: { type: Number, min: 1, max: 240 },
  // One small question a parent can ask the child, also a parent who cannot read the homework.
  ask: text(160),
  file: ref('HomeworkFile'),
  by: ref('User'),
}, { timestamps: true });
homework.index({ classroom: 1, dueOn: 1 });
export const Homework = model('Homework', homework);

/** A message to the parents of a class, or of one child. */
const notice = new Schema({
  classroom: ref('ClassRoom', { required: true }),
  student: ref('Student'),
  text: text(500, { required: true }),
  by: text(80),
  byUser: ref('User'),
  seenBy: [ref('Parent')],
}, { timestamps: true });
notice.index({ classroom: 1, createdAt: -1 });
export const Notice = model('Notice', notice);

/** A classroom screen that shows a code and waits for the teacher to type it. */
export const Pairing = model('Pairing', new Schema({
  code: { type: String, required: true, unique: true },
  secretHash: { type: String, required: true, index: true },
  classroom: ref('ClassRoom'),
  expiresAt: { type: Date, required: true, expires: 0 },
}));

export const ANSWERS = ['self', 'helped', 'not_done'];
export const REASONS = ['not_understood', 'ill', 'away', 'other'];
export const MARKS = ['verified', 'not_done', 'excused', 'absent'];

const signOff = new Schema({
  homework: ref('Homework', { required: true }),
  student: ref('Student', { required: true, index: true }),
  answer: { type: String, enum: ANSWERS },
  reason: { type: String, enum: REASONS },
  // Not understood: which question, in the parent's words, and when the teacher explained it again.
  stuck: text(80),
  explainedAt: Date,
  via: { type: String, enum: ['passkey', 'diary', 'dummy'] },
  parent: ref('Parent'),
  credentialId: String,
  signedAt: Date,
  teacherMark: { type: String, enum: MARKS },
  markedAt: Date,
}, { timestamps: true });
signOff.index({ homework: 1, student: 1 }, { unique: true });
export const SignOff = model('SignOff', signOff);

/**
 * A page of the notebook, added by the parent. MongoDB removes it by itself some days after the homework was due.
 * It is not in the backup, because a file that travels would keep it for longer.
 */
const PHOTO_DAYS = 7;
export const photoEnd = (dueOn) => new Date(closesAt(dueOn).getTime() + PHOTO_DAYS * 86400000);
const pagePhoto = new Schema({
  homework: ref('Homework', { required: true }),
  student: ref('Student', { required: true, index: true }),
  classroom: ref('ClassRoom', { required: true }),
  parent: ref('Parent', { index: true }),
  data: { type: Buffer, required: true },
  size: Number,
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });
pagePhoto.index({ homework: 1, student: 1 }, { unique: true });
export const PagePhoto = model('PagePhoto', pagePhoto);

// One-time passkey challenges. What the parent is signing is stored here, not
// taken from the browser a second time, so the answers cannot change after the scan.
const challenge = new Schema({
  kind: { type: String, enum: ['register', 'login', 'signoff'], required: true },
  challenge: { type: String, required: true },
  parent: ref('Parent'),
  payload: Schema.Types.Mixed,
  expiresAt: { type: Date, required: true, expires: 0 },
});
export const Challenge = model('Challenge', challenge);

const luckyCheck = new Schema({
  classroom: ref('ClassRoom', { required: true }),
  day: { type: String, required: true },
  picks: [{ _id: false, student: ref('Student'), result: { type: String, enum: ['passed', 'failed'] }, at: Date }],
}, { timestamps: true });
luckyCheck.index({ classroom: 1, day: 1 }, { unique: true });
export const LuckyCheck = model('LuckyCheck', luckyCheck);

/** What the class teacher does for a child who falls behind. The notes are for the class teacher only. */
export const STEPS = ['talked', 'called', 'met', 'plan'];
export const OUTCOMES = ['better', 'left', 'other_help'];
const supportCase = new Schema({
  classroom: ref('ClassRoom', { required: true }),
  student: ref('Student', { required: true }),
  steps: [{ _id: false, kind: { type: String, enum: STEPS, required: true }, note: text(300), by: text(80), at: Date }],
  openedAt: { type: Date, required: true },
  lastStepAt: { type: Date, required: true },
  closedAt: Date,
  outcome: { type: String, enum: OUTCOMES },
}, { timestamps: true });
supportCase.index({ classroom: 1, closedAt: 1 });
// One open plan per child.
supportCase.index({ student: 1 }, { unique: true, partialFilterExpression: { outcome: null } });
export const SupportCase = model('SupportCase', supportCase);

/** Who changed what in a school. Nobody can edit it, and entries leave by themselves after a year. */
const change = new Schema({ school: ref('School', { required: true }), by: text(80), role: String, what: text(200), at: { type: Date, required: true, expires: 365 * 86400 } });
change.index({ school: 1, at: -1 });
export const Change = model('Change', change);

/** Who signed in and who opened children's data: one row per person, action and day. India's data rules ask for a year of this. */
const access = new Schema({
  school: ref('School'), user: ref('User', { required: true }), by: text(80), role: String,
  what: text(120, { required: true }), day: { type: String, required: true }, times: { type: Number, default: 0 },
  at: { type: Date, required: true, expires: 400 * 86400 },
});
access.index({ user: 1, school: 1, what: 1, day: 1 }, { unique: true });
access.index({ school: 1, at: -1 });
export const Access = model('Access', access);
