import { Router } from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import QRCode from 'qrcode';
import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { ClassRoom, Homework, HomeworkFile, LuckyCheck, MARKS, Notice, PagePhoto, Pairing, Parent, photoEnd, RELATIONS, School, SignOff, STAFF, Student, SupportCase } from '../models.js';
import { bad, classFilter, HttpError, id, isObject, managedClass, managesClass, need, notFound, ownClass, str } from '../http.js';
import { tellParents } from '../reminder.js';
import { seesPhotos } from './photos.js';
import { addDays, closesAt, isDay, isOpen, monthDays, nextSchoolDay, today } from '../dates.js';
import { monthReport } from '../report.js';
import { weekLoad } from '../load.js';
import { noteChange } from '../changes.js';
import { noteAccess } from '../access.js';
import { beforeJoining, classRecord, className, dayStatus, lastDueDay, missedAlerts, statusOf, weekGoal } from '../status.js';

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export const classes = Router();
classes.use(need(...STAFF));

const FILE_TYPES = {
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

const person = (s) => ({ id: s._id, name: s.name, rollNo: s.rollNo });

/** The two things a teacher may add: about how long it takes, and a question for the parent to ask. */
function extras({ minutes, ask }) {
  const n = minutes === undefined || minutes === null || minutes === '' ? undefined : Number(minutes);
  if (n !== undefined && (!Number.isInteger(n) || n < 1 || n > 240)) throw bad('Minutes must be from 1 to 240');
  return { minutes: n, ask: str(ask, 'Question', { optional: true, max: 160 }) || undefined };
}

async function ownHomework(req, homeworkId) {
  const homework = await Homework.findById(id(homeworkId));
  if (!homework) throw notFound('Homework not found');
  return { homework, room: await ownClass(req, homework.classroom) };
}

/** A subject teacher changes and checks only the homework they gave. */
const mayChange = (user, room, homework) => managesClass(user, room) || user._id.equals(homework.by);

async function changeableHomework(req, homeworkId) {
  const { homework, room } = await ownHomework(req, homeworkId);
  if (!mayChange(req.user, room, homework)) throw new HttpError(403, 'other_teacher', 'Another teacher gave this homework');
  return homework;
}

classes.get('/classes', async (req, res) => {
  const rooms = await ClassRoom.find(classFilter(req.user)).sort('grade section').populate('school', 'name');
  res.json(rooms.map((r) => ({
    id: r.id, name: className(r), school: r.school.name, schoolId: r.school.id, manages: managesClass(req.user, r),
    subjects: managesClass(req.user, r) ? [] : r.subjects.filter((s) => req.user._id.equals(s.teacher)).map((s) => s.name),
  })));
});

classes.get('/classes/:id', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const manages = managesClass(req.user, room);
  const now = today();
  const holidays = ((await School.findById(room.school._id).select('holidays').lean()).holidays ?? []).filter((h) => h.day >= now);
  const nextDue = nextSchoolDay(now, holidays.map((h) => h.day));
  const students = (await Student.find({ classroom: room._id }).select('_id').lean()).map((s) => s._id);
  const [goal, alerts, checkDay, given, phones, load] = await Promise.all([
    weekGoal(room, now), manages ? missedAlerts(room._id) : { missed: [], unsigned: [] }, lastDueDay(room._id),
    Homework.countDocuments({ classroom: room._id, dueOn: nextDue }),
    Parent.distinct('students', { students: { $in: students }, 'passkeys.0': { $exists: true } }), weekLoad(room, nextDue),
  ]);
  const mine = room.subjects.filter((s) => manages || req.user._id.equals(s.teacher)).map((s) => s.name);
  res.json({
    id: room.id, name: className(room), school: room.school.name, manages, subjects: [...new Set(mine)],
    today: now, nextDue, holidays, cutoff: config.cutoff,
    goal, activities: room.activities, panelNames: Boolean(room.panelNames), photos: Boolean(room.photos), load,
    alerts: alerts.missed, silent: alerts.unsigned.map((a) => ({ ...a, phone: phones.some((p) => p.equals(a.student.id)) })),
    students: students.length, registered: students.filter((s) => phones.some((p) => p.equals(s))).length,
    panels: room.panels.length, given, free: !given && room.freeDays.includes(nextDue), toCheck: checkDay ? await leftToCheck(room, checkDay, req.user) : null,
  });
});

classes.put('/classes/:id/settings', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const target = Number(req.body.target);
  if (!Number.isInteger(target) || target < 1 || target > 100) throw bad('Goal must be from 1 to 100');
  if (!Array.isArray(req.body.activities)) throw bad('Activities are missing');
  const activities = req.body.activities.map((a) => str(a, 'Activity', { max: 120 })).slice(0, 20);
  if (!activities.length) throw bad('Keep at least one activity');
  room.goal = { target, reward: str(req.body.reward, 'Reward', { max: 120 }) };
  room.activities = activities;
  if (req.body.panelNames !== undefined) room.panelNames = req.body.panelNames === true;
  if (req.body.photos !== undefined) room.photos = req.body.photos === true;
  await room.save();
  res.json({ ok: true });
});

/** One month of the class, child by child, for the teacher's register and the parents' meeting. */
classes.get('/classes/:id/report', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const month = req.query.month ?? today().slice(0, 7);
  const range = monthDays(month);
  if (!range) throw bad('Month is not valid');
  await noteAccess(req.user, `Opened the month report of class ${className(room)}`, room.school);
  res.json({ month, today: today(), className: className(room), school: room.school.name, ...await monthReport(room._id, range) });
});

/** "No homework for this day", so that parents see it was not forgotten. Homework given later takes it back. */
classes.put('/classes/:id/free', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const { day, free } = req.body;
  if (!isDay(day) || !isOpen(day)) throw bad('Choose a coming day');
  if (free && await Homework.exists({ classroom: room._id, dueOn: day })) throw bad('This day already has homework', 'has_homework');
  // Past days are of no use to anybody.
  room.freeDays = [...new Set([...room.freeDays.filter((d) => d !== day && d >= today()), ...(free ? [day] : [])])];
  await room.save();
  res.json({ ok: true });
});

/* Students and parents */

classes.get('/classes/:id/students', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const students = await Student.find({ classroom: room._id }).sort('rollNo').lean();
  const parents = await Parent.find({ students: { $in: students.map((s) => s._id) } }).lean();
  await noteAccess(req.user, `Opened the list of children and parents of class ${className(room)}`, room.school);
  res.json(students.map((s) => ({
    ...person(s),
    parents: parents.filter((p) => p.students.some((x) => x.equals(s._id))).map((p) => ({
      id: p._id, name: p.name, relation: p.relation, registered: p.passkeys.length > 0,
    })),
  })));
});

classes.post('/classes/:id/students', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const student = await Student.create({
    classroom: room._id, name: str(req.body.name, 'Name', { max: 80 }), rollNo: Number(req.body.rollNo), joinedOn: today(),
  });
  res.status(201).json({ id: student.id });
});

const MAX_ROWS = 150;

/** A whole class at once. Sending the same list again adds only what is new. */
classes.post('/classes/:id/students/import', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const { students } = req.body;
  if (!Array.isArray(students) || !students.length) throw bad('The list is empty');
  if (students.length > MAX_ROWS) throw bad(`Add at most ${MAX_ROWS} students at a time`);
  const rows = students.map((s) => {
    if (!isObject(s) || !Number.isInteger(s.rollNo) || s.rollNo < 1 || s.rollNo > 999) throw bad('Roll numbers must be from 1 to 999');
    return {
      rollNo: s.rollNo,
      name: str(s.name, 'Name', { max: 80 }),
      parents: (Array.isArray(s.parents) ? s.parents : []).slice(0, 6).map((p) => {
        if (!isObject(p) || !RELATIONS.includes(p.relation)) throw bad('Relation is not valid');
        return { relation: p.relation, name: str(p.name, 'Name', { max: 80 }) };
      }),
    };
  });
  if (new Set(rows.map((r) => r.rollNo)).size !== rows.length) throw bad('A roll number is in the list twice');

  const byRoll = new Map((await Student.find({ classroom: room._id }).lean()).map((s) => [s.rollNo, s]));
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const taken = rows.filter((r) => byRoll.has(r.rollNo) && !same(byRoll.get(r.rollNo).name, r.name));
  // Nothing is saved, so a wrong list can never mix two children.
  if (taken.length) {
    throw new HttpError(409, 'roll_taken', `Nothing was saved. These roll numbers already belong to another child: ${taken.map((r) => r.rollNo).join(', ')}`);
  }
  const created = await Student.create(rows.filter((r) => !byRoll.has(r.rollNo)).map((r) => ({ classroom: room._id, name: r.name, rollNo: r.rollNo, joinedOn: today() })), { ordered: true }) ?? [];
  for (const s of created) byRoll.set(s.rollNo, s);
  const ids = rows.map((r) => byRoll.get(r.rollNo)._id);
  const known = await Parent.find({ students: { $in: ids } }).select('name relation students').lean();
  const newParents = rows.flatMap((r) => {
    const student = byRoll.get(r.rollNo)._id;
    return r.parents
      .filter((p) => !known.some((k) => k.relation === p.relation && same(k.name, p.name) && k.students.some((x) => x.equals(student))))
      .map((p) => ({ ...p, students: [student] }));
  });
  await Parent.insertMany(newParents);
  res.status(201).json({ students: created.length, parents: newParents.length });
});

async function ownStudent(req, studentId) {
  const student = await Student.findById(id(studentId));
  if (!student) throw notFound('Student not found');
  await managedClass(req, student.classroom);
  return student;
}

/** The parent, only if one of their children is in a class of this teacher. */
async function ownParent(req, parentId) {
  const parent = await Parent.findById(id(parentId)).populate('students', 'classroom');
  if (!parent) throw notFound('Parent not found');
  for (const s of parent.students) {
    const allowed = await managedClass(req, s.classroom).catch(() => null);
    if (allowed) return parent;
  }
  throw notFound('Parent not found');
}

classes.put('/students/:id', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  student.set({ name: str(req.body.name, 'Name', { max: 80 }), rollNo: Number(req.body.rollNo) });
  await student.save();
  res.json({ ok: true });
});

/** To another class of the same school. The parents and their phones come along. */
classes.put('/students/:id/class', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  const from = await ClassRoom.findById(student.classroom);
  const to = await managedClass(req, id(req.body.classId, 'class'));
  if (!from.school.equals(to.school._id)) throw bad('Choose a class of the same school');
  if (from._id.equals(to._id)) throw bad('The child is already in this class');
  student.set({ classroom: to._id, rollNo: Number(req.body.rollNo), joinedOn: today() });
  await student.save();
  await SupportCase.updateMany({ student: student._id, outcome: null }, { $set: { classroom: to._id } });
  await LuckyCheck.updateMany({ classroom: from._id }, { $pull: { picks: { student: student._id } } });
  // The next class has other teachers, and the photos were meant for these.
  await PagePhoto.deleteMany({ student: student._id });
  // Messages about this child must not stay behind with a class that no longer has them.
  await Notice.updateMany({ student: student._id }, { $set: { classroom: to._id } });
  await noteChange(req, to.school, `Moved a child from ${className(from)} to ${className(to)}, roll number ${student.rollNo}`);
  res.json({ ok: true });
});

/** Takes the child off these parents. A parent with no child left is deleted with their phone. */
async function unlinkParents(studentId, parentId) {
  const parents = await Parent.find({ students: studentId, ...(parentId && { _id: parentId }) }).select('_id');
  const ids = parents.map((p) => p._id);
  await PagePhoto.deleteMany({ student: studentId, parent: { $in: ids } });
  await Parent.updateMany({ _id: { $in: ids } }, { $pull: { students: studentId } });
  await Parent.deleteMany({ _id: { $in: ids }, students: { $size: 0 } });
  return ids.length;
}

/** For a child who has left: removes everything the portal holds about them. */
classes.delete('/students/:id', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  await SignOff.deleteMany({ student: student._id });
  await LuckyCheck.updateMany({ 'picks.student': student._id }, { $pull: { picks: { student: student._id } } });
  await SupportCase.deleteMany({ student: student._id });
  await Notice.deleteMany({ student: student._id });
  await PagePhoto.deleteMany({ student: student._id });
  await unlinkParents(student._id);
  await Student.deleteOne({ _id: student._id });
  // The name goes too, so the list of changes does not keep it.
  await noteChange(req, (await ClassRoom.findById(student.classroom)).school, `Removed the child with roll number ${student.rollNo} and all their records`);
  res.json({ ok: true });
});

classes.delete('/students/:id/parents/:parentId', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  if (!await unlinkParents(student._id, id(req.params.parentId))) throw notFound('Parent not found');
  res.json({ ok: true });
});

classes.post('/students/:id/parents', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  const parent = await Parent.create({
    name: str(req.body.name, 'Name', { max: 80 }), relation: str(req.body.relation, 'Relation'), students: [student._id],
  });
  res.status(201).json({ id: parent.id });
});

/**
 * A new QR code opens the children of this parent. A child in a class that this teacher does not manage must not come
 * with it, or removing a phone and scanning the code oneself would open another class. Those children get their own
 * entry, and their own teacher shows the code for it. The parent puts both together again by scanning both.
 */
async function keepOwnChildren(req, parent) {
  if (parent.students.length < 2) return false;
  const children = await Student.find({ _id: { $in: parent.students } }).select('classroom').lean();
  const rooms = (await ClassRoom.find({ _id: { $in: children.map((c) => c.classroom) }, ...classFilter(req.user) })).filter((r) => managesClass(req.user, r));
  const others = children.filter((c) => !rooms.some((r) => r._id.equals(c.classroom))).map((c) => c._id);
  if (!others.length) return false;
  await Parent.create({ name: parent.name, relation: parent.relation, students: others });
  await Parent.updateOne({ _id: parent._id }, { $pull: { students: { $in: others } } });
  return true;
}

classes.post('/parents/:id/invite', async (req, res) => {
  const parent = await ownParent(req, req.params.id);
  if (parent.passkeys.length) throw bad('Already registered. Remove the old phone first.', 'already_registered');
  const split = await keepOwnChildren(req, { ...parent.toObject(), students: parent.students.map((s) => s._id) });
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + config.inviteDays * 86400000);
  await Parent.updateOne({ _id: parent._id }, { $set: { invite: { tokenHash: hashToken(token), expiresAt } } });
  const url = `${config.origin}/join/${token}`;
  res.json({ url, qr: await QRCode.toDataURL(url, { width: 480, margin: 1 }), expiresAt, split });
});

/** Slips for a parents' meeting: a QR code for every child who has no registered parent yet. */
classes.post('/classes/:id/invites', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const students = await Student.find({ classroom: room._id }).sort('rollNo').lean();
  const parents = await Parent.find({ students: { $in: students.map((s) => s._id) } }).lean();
  const expiresAt = new Date(Date.now() + config.inviteDays * 86400000);
  const slips = [];
  for (const s of students) {
    const own = parents.filter((p) => p.students.some((x) => x.equals(s._id)));
    if (own.some((p) => p.passkeys.length)) continue;
    for (const p of own) {
      await keepOwnChildren(req, p);
      const token = randomBytes(24).toString('base64url');
      await Parent.updateOne({ _id: p._id }, { $set: { invite: { tokenHash: hashToken(token), expiresAt } } });
      slips.push({ student: s.name, rollNo: s.rollNo, parent: p.name, relation: p.relation, svg: await QRCode.toString(`${config.origin}/join/${token}`, { type: 'svg', margin: 1 }) });
    }
  }
  res.json({ className: className(room), school: room.school.name, expiresAt, slips, noParent: students.filter((s) => !parents.some((p) => p.students.some((x) => x.equals(s._id)))).map((s) => s.name) });
});

classes.delete('/parents/:id/passkeys', async (req, res) => {
  const parent = await ownParent(req, req.params.id);
  await Parent.updateOne({ _id: parent._id }, { $set: { passkeys: [], push: [] } });
  await PagePhoto.deleteMany({ parent: parent._id });
  // Every class of this parent sees it: the first step of somebody else signing in their place.
  const children = await Student.find({ _id: { $in: parent.students.map((s) => s._id) } }).populate('classroom', 'grade section school').lean();
  for (const c of children) await noteChange(req, c.classroom.school, `Removed the phone of a parent of roll number ${c.rollNo}, class ${className(c.classroom)}`);
  res.json({ ok: true });
});

/* Homework */

classes.get('/classes/:id/homework', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const now = today();
  const { students, homework, signOff, status } = await classRecord(room._id, addDays(now, -14), addDays(now, 60));
  res.json(homework.reverse().map((h) => {
    const counts = { done: 0, not_done: 0, unsigned: 0, excused: 0 };
    let confused = 0;
    for (const s of students) {
      counts[status(h, s)] += 1;
      if (signOff(h, s)?.reason === 'not_understood') confused += 1;
    }
    return {
      id: h._id, subject: h.subject, title: h.title, assignedOn: h.assignedOn, dueOn: h.dueOn,
      open: isOpen(h.dueOn), counts, confused, minutes: h.minutes ?? null,
    };
  }));
});

classes.post('/classes/:id/homework', upload.single('file'), async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { dueOn } = req.body;
  if (!isDay(dueOn)) throw bad('Due date is not valid');
  if (!isOpen(dueOn)) throw bad('Due date must be a coming day');
  const fields = {
    classroom: room._id,
    subject: str(req.body.subject, 'Subject', { max: 40 }),
    title: str(req.body.title, 'Homework', { max: 140 }),
    details: str(req.body.details, 'Details', { optional: true, max: 2000 }),
    assignedOn: today(),
    dueOn,
    by: req.user._id,
    ...extras(req.body),
  };
  if (req.file) {
    const looksRight = FILE_TYPES[req.file.mimetype];
    if (!looksRight?.(req.file.buffer)) throw bad('Attach a JPG, PNG or PDF file', 'file_type');
    const file = await HomeworkFile.create({
      classroom: room._id,
      name: Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 200),
      mime: req.file.mimetype,
      data: req.file.buffer,
    });
    fields.file = file._id;
  }
  const homework = await Homework.create(fields);
  await ClassRoom.updateOne({ _id: room._id }, { $pull: { freeDays: dueOn } });
  res.status(201).json({ id: homework.id });
});

classes.get('/homework/:id', async (req, res) => {
  const { homework, room } = await ownHomework(req, req.params.id);
  const [students, signOffs] = await Promise.all([
    Student.find({ classroom: homework.classroom }).sort('rollNo').lean(),
    SignOff.find({ homework: homework._id }).populate('parent', 'name relation').lean(),
  ]);
  const byStudent = new Map(signOffs.map((s) => [String(s.student), s]));
  res.json({
    id: homework.id, classId: room.id, subject: homework.subject, title: homework.title, details: homework.details,
    assignedOn: homework.assignedOn, dueOn: homework.dueOn, file: homework.file ?? null, minutes: homework.minutes ?? null, ask: homework.ask ?? '',
    canChange: mayChange(req.user, room, homework), open: isOpen(homework.dueOn), closesAt: closesAt(homework.dueOn),
    students: students.map((s) => {
      const so = byStudent.get(String(s._id));
      return {
        ...person(s), status: !so && beforeJoining(homework, s) ? 'excused' : statusOf(so), answer: so?.answer ?? null, reason: so?.reason ?? null, stuck: so?.stuck ?? '',
        via: so?.via ?? null, signedAt: so?.signedAt ?? null, mark: so?.teacherMark ?? null,
        parent: so?.parent ? { name: so.parent.name, relation: so.parent.relation } : null,
      };
    }),
  });
});

/**
 * A signature belongs to the exact text the parent saw. So signed homework changes only while parents can still sign,
 * only when the teacher asks for it (again), and then the old signs go and those parents are told.
 */
async function dropSigns(homework, again, { open = isOpen(homework.dueOn), kind = 'changed' } = {}) {
  if (!await SignOff.exists({ homework: homework._id })) return;
  if (!again) throw bad('Parents have already signed this homework', 'already_signed');
  if (!open) throw bad('Sign-off has closed, so this homework can no longer be changed', 'closed');
  if (await SignOff.exists({ homework: homework._id, teacherMark: { $in: MARKS } })) throw bad('You have already checked this homework, so it can no longer be changed', 'checked');
  const signed = (await SignOff.find({ homework: homework._id, via: 'passkey' }).select('student').lean()).map((s) => s.student);
  await SignOff.deleteMany({ homework: homework._id });
  tellParents(signed, kind).catch((err) => console.error('Message round failed:', err.name));
}

classes.delete('/homework/:id', async (req, res) => {
  const homework = await changeableHomework(req, req.params.id);
  await dropSigns(homework, req.query.again === '1', { kind: 'removed' });
  await Homework.deleteOne({ _id: homework._id });
  await PagePhoto.deleteMany({ homework: homework._id });
  if (homework.file) await HomeworkFile.deleteOne({ _id: homework.file });
  res.json({ ok: true });
});

/** mark: verified | not_done | excused | diary (signed on paper) | null (clear the teacher's mark) */
async function setMark(homeworkId, studentId, mark) {
  const target = { homework: homeworkId, student: studentId };
  const now = new Date();
  if (mark === 'diary') {
    await SignOff.updateOne(target, {
      $set: { answer: 'self', via: 'diary', signedAt: now, markedAt: now },
      $unset: { teacherMark: 1, reason: 1, stuck: 1, explainedAt: 1, parent: 1, credentialId: 1 },
    }, { upsert: true });
  } else if (mark === null) {
    await SignOff.updateOne(target, { $unset: { teacherMark: 1, markedAt: 1 } });
    // A paper sign is also the teacher's entry, so clearing takes it away too.
    await SignOff.deleteOne({ ...target, via: 'diary' });
  } else if (MARKS.includes(mark)) {
    await SignOff.updateOne(target, { $set: { teacherMark: mark, markedAt: now } }, { upsert: true });
  } else {
    throw bad('Mark is not valid');
  }
}

classes.put('/homework/:id/marks/:studentId', async (req, res) => {
  const homework = await changeableHomework(req, req.params.id);
  const student = await Student.findOne({ _id: id(req.params.studentId), classroom: homework.classroom });
  if (!student) throw notFound('Student not found');
  await setMark(homework._id, student._id, req.body.mark);
  res.json({ status: statusOf(await SignOff.findOne({ homework: homework._id, student: student._id }).lean()) });
});

classes.put('/homework/:id', async (req, res) => {
  const homework = await changeableHomework(req, req.params.id);
  const { dueOn } = req.body;
  if (!isDay(dueOn) || !isOpen(dueOn)) throw bad('Due date must be a coming day');
  // Asked before the new due day is set: a day that has closed stays closed.
  const open = isOpen(homework.dueOn);
  homework.set({
    subject: str(req.body.subject, 'Subject', { max: 40 }), title: str(req.body.title, 'Homework', { max: 140 }),
    details: str(req.body.details, 'Details', { optional: true, max: 2000 }), dueOn, ...extras(req.body),
  });
  await dropSigns(homework, req.body.again === true, { open });
  await homework.save();
  await PagePhoto.updateMany({ homework: homework._id }, { $set: { expiresAt: photoEnd(dueOn) } });
  res.json({ ok: true });
});

/* Daily check: the whole class and all subjects of one day on one page */

async function leftToCheck(room, day, user) {
  const { students, homework, status } = await classRecord(room._id, day, day);
  const mine = homework.filter((h) => mayChange(user, room, h));
  const days = students.map((s) => dayStatus(mine.map((h) => status(h, s))));
  return { day, open: isOpen(day), homework: mine.length, unsigned: days.filter((d) => d === 'unsigned').length, notDone: days.filter((d) => d === 'not_done').length };
}

classes.get('/classes/:id/check', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const asked = req.query.day;
  if (asked !== undefined && !isDay(asked)) throw bad('Day is not valid');
  const day = asked ?? await lastDueDay(room._id) ?? (await Homework.findOne({ classroom: room._id }).sort('dueOn').lean())?.dueOn;
  if (!day) return res.json({ day: null });
  const { students, homework, signOff, status } = await classRecord(room._id, day, day);
  const [before, after, phones, photos] = await Promise.all([
    lastDueDay(room._id, addDays(day, -1)),
    Homework.findOne({ classroom: room._id, dueOn: { $gt: day } }).sort('dueOn').lean(),
    Parent.distinct('students', { students: { $in: students.map((s) => s._id) }, 'passkeys.0': { $exists: true } }),
    PagePhoto.find({ homework: { $in: homework.filter((h) => seesPhotos(req.user, room, h)).map((h) => h._id) } }).select('homework student').lean(),
  ]);
  res.json({
    day, open: isOpen(day), previousDay: before, nextDay: after?.dueOn ?? null,
    homework: homework.map((h) => ({ id: h._id, subject: h.subject, title: h.title, canChange: mayChange(req.user, room, h) })),
    students: students.map((s) => ({
      ...person(s), phone: phones.some((p) => p.equals(s._id)), status: dayStatus(homework.map((h) => status(h, s))),
      items: homework.map((h) => {
        const so = signOff(h, s);
        return { homeworkId: h._id, status: status(h, s), answer: so?.answer ?? null, reason: so?.reason ?? null, stuck: so?.stuck ?? '', via: so?.via ?? null, mark: so?.teacherMark ?? null, photo: photos.find((p) => p.homework.equals(h._id) && p.student.equals(s._id))?._id ?? null };
      }),
    })),
  });
});

/** One tap for everybody whose parent said it is done. Marks the teacher already made stay, and no missing sign is filled in. */
classes.put('/classes/:id/check', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { day } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  const homework = (await Homework.find({ classroom: room._id, dueOn: day }).lean()).filter((h) => mayChange(req.user, room, h));
  if (!homework.length) throw notFound('No homework for this day');
  const { modifiedCount } = await SignOff.updateMany(
    { homework: { $in: homework.map((h) => h._id) }, answer: { $in: ['self', 'helped'] }, teacherMark: null },
    { $set: { teacherMark: 'verified', markedAt: new Date() } },
  );
  res.json({ marked: modifiedCount });
});

/** The diaries of several children at once. Only subjects without any answer or mark are filled in. */
classes.put('/classes/:id/diaries', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { day, studentIds } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  if (!Array.isArray(studentIds) || !studentIds.length || studentIds.length > MAX_ROWS) throw bad('Choose the children');
  const wanted = new Set(studentIds.map((s) => id(s, 'student')));
  const { students, homework, status } = await classRecord(room._id, day, day);
  const now = new Date();
  const open = students.filter((s) => wanted.has(String(s._id)))
    .flatMap((s) => homework.filter((h) => mayChange(req.user, room, h) && status(h, s) === 'unsigned').map((h) => ({ homework: h._id, student: s._id })));
  if (open.length) {
    await SignOff.bulkWrite(open.map((filter) => ({ updateOne: { filter, update: { $set: { answer: 'self', via: 'diary', signedAt: now, markedAt: now } }, upsert: true } })));
  }
  res.json({ marked: open.length });
});

/** One tap for a child's whole day. Subjects of other teachers stay as they are. */
classes.put('/classes/:id/check/:studentId', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { day, mark } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  const student = await Student.findOne({ _id: id(req.params.studentId), classroom: room._id });
  if (!student) throw notFound('Student not found');
  const homework = (await Homework.find({ classroom: room._id, dueOn: day }).lean()).filter((h) => mayChange(req.user, room, h));
  if (!homework.length) throw notFound('No homework for this day');
  for (const h of homework) await setMark(h._id, student._id, mark);
  res.json({ ok: true });
});

/* Messages to parents */

const NOTICE_DAYS = 30;
/** What the class teacher writes about one child is not for the other teachers. */
const noticeFilter = (user, room) => (managesClass(user, room) ? {} : { $or: [{ student: null }, { byUser: user._id }] });

classes.get('/classes/:id/notices', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const [notices, students, parents] = await Promise.all([
    Notice.find({ classroom: room._id, ...noticeFilter(req.user, room), createdAt: { $gt: new Date(Date.now() - NOTICE_DAYS * 86400000) } }).sort('-createdAt').limit(50).lean(),
    Student.find({ classroom: room._id }).sort('rollNo').lean(),
    Parent.find({ 'passkeys.0': { $exists: true }, students: { $in: await Student.distinct('_id', { classroom: room._id }) } }).select('students').lean(),
  ]);
  /** Children whose family can read it here, and those whose family opened it. */
  const reach = (n) => {
    const to = students.filter((s) => !n.student || n.student.equals(s._id));
    const families = (list) => to.filter((s) => list.some((p) => p.students.some((x) => x.equals(s._id)))).length;
    return { seen: families(parents.filter((p) => (n.seenBy ?? []).some((x) => x.equals(p._id)))), phones: families(parents) };
  };
  const byId = new Map(students.map((s) => [String(s._id), s.name]));
  res.json({
    students: students.map(person),
    notices: notices.map((n) => ({ id: n._id, text: n.text, by: n.by, at: n.createdAt, canDelete: managesClass(req.user, room) || req.user._id.equals(n.byUser), student: n.student ? byId.get(String(n.student)) ?? null : null, ...reach(n) })),
  });
});

classes.post('/classes/:id/notices', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { studentId } = req.body;
  const students = await Student.find({ classroom: room._id, ...(studentId && { _id: id(studentId, 'student') }) }).select('_id').lean();
  if (studentId && !students.length) throw notFound('Student not found');
  const notice = await Notice.create({
    classroom: room._id, student: studentId || undefined, text: str(req.body.text, 'Message', { max: 500 }), by: req.user.name, byUser: req.user._id,
  });
  // The teacher does not wait for 40 phones.
  tellParents(students.map((s) => s._id)).catch((err) => console.error('Message round failed:', err.name));
  res.status(201).json({ id: notice.id });
});

classes.delete('/classes/:id/notices/:noticeId', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { deletedCount } = await Notice.deleteOne({ _id: id(req.params.noticeId), classroom: room._id, ...(!managesClass(req.user, room) && { byUser: req.user._id }) });
  if (!deletedCount) throw notFound('Message not found');
  res.json({ ok: true });
});

/* Classroom screens */

const codes = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.user.id, message: { code: 'too_many', message: 'Please wait a few minutes' } });

classes.post('/classes/:id/panels', codes, async (req, res) => {
  const room = await managedClass(req, req.params.id);
  const code = str(req.body.code, 'Code', { max: 12 }).replace(/\D/g, '');
  const { modifiedCount } = await Pairing.updateOne({ code, classroom: null, expiresAt: { $gt: new Date() } }, { $set: { classroom: room._id } });
  if (!modifiedCount) throw bad('This code is wrong or too old. Look at the screen again.', 'wrong_code');
  res.json({ ok: true });
});

classes.delete('/classes/:id/panels', async (req, res) => {
  const room = await managedClass(req, req.params.id);
  await ClassRoom.updateOne({ _id: room._id }, { $set: { panels: [] } });
  res.json({ ok: true });
});
