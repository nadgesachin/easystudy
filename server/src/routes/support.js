import { Router } from 'express';
import { Homework, OUTCOMES, SignOff, STAFF, STEPS, Student, SupportCase } from '../models.js';
import { bad, HttpError, id, isClassTeacher, managedClass, managesClass, need, notFound, ownClass, str } from '../http.js';
import { addDays, clock, today } from '../dates.js';
import { missedAlerts } from '../status.js';
import { doubtsOf } from '../doubts.js';
import { childProgress } from '../progress.js';
import { tellParents } from '../reminder.js';
import { noteAccess } from '../access.js';
import { className } from '../status.js';

/** Finding out why homework was not done, and what was done about it. */
export const support = Router();
support.use(need(...STAFF));

const DOUBT_DAYS = 7;

/* Doubts */

support.get('/classes/:id/doubts', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const all = managesClass(req.user, room);
  const doubts = await doubtsOf(room._id, addDays(today(), -DOUBT_DAYS), addDays(today(), 7));
  res.json(doubts.filter((d) => all || req.user._id.equals(d.by)).map(({ by: _by, ...d }) => d));
});

/** The teacher went through it again. Only parents whose child was stuck hear about it. */
support.post('/homework/:id/explained', async (req, res) => {
  const homework = await Homework.findById(id(req.params.id));
  if (!homework) throw notFound('Homework not found');
  const room = await ownClass(req, homework.classroom);
  if (!managesClass(req.user, room) && !req.user._id.equals(homework.by)) throw new HttpError(403, 'other_teacher', 'Another teacher gave this homework');
  const waiting = await SignOff.find({ homework: homework._id, reason: 'not_understood', explainedAt: null }).select('student').lean();
  await SignOff.updateMany({ _id: { $in: waiting.map((s) => s._id) } }, { $set: { explainedAt: clock.now() } });
  tellParents(waiting.map((s) => s.student), 'explained').catch((err) => console.error('Message round failed:', err.name));
  res.json({ children: waiting.length });
});

/* One child */

async function childOf(req, find) {
  const room = await find(req, req.params.id);
  const student = await Student.findOne({ _id: id(req.params.studentId), classroom: room._id });
  if (!student) throw notFound('Student not found');
  return { room, student };
}

const caseView = (c) => c && {
  id: c._id, openedAt: c.openedAt, closedAt: c.closedAt ?? null, outcome: c.outcome ?? null,
  steps: c.steps.map(({ kind, note, by, at }) => ({ kind, note: note ?? '', by, at })),
};

support.get('/classes/:id/children/:studentId', async (req, res) => {
  const { room, student } = await childOf(req, managedClass);
  const [progress, open] = await Promise.all([childProgress(student), SupportCase.findOne({ student: student._id, outcome: null }).lean()]);
  await noteAccess(req.user, `Opened a child’s page in class ${className(room)}`, room.school);
  res.json({ id: student.id, name: student.name, rollNo: student.rollNo, progress, ...(isClassTeacher(req.user, room) ? { support: caseView(open) ?? null } : { planOpen: Boolean(open) }) });
});

/* Support plans, class teacher only */

async function planClass(req, classId) {
  const room = await managedClass(req, classId);
  if (!isClassTeacher(req.user, room)) throw new HttpError(403, 'class_teacher_only', 'Only the class teacher can do this');
  return room;
}

support.get('/classes/:id/support', async (req, res) => {
  const room = await planClass(req, req.params.id);
  const [cases, { missed }] = await Promise.all([
    SupportCase.find({ classroom: room._id, $or: [{ outcome: null }, { closedAt: { $gt: new Date(clock.now() - 30 * 86400000) } }] }).sort('lastStepAt').populate('student', 'name rollNo').lean(),
    missedAlerts(room._id),
  ]);
  const known = cases.filter((c) => c.student);
  const row = (c) => ({ ...caseView(c), student: { id: c.student._id, name: c.student.name, rollNo: c.student.rollNo } });
  const open = known.filter((c) => !c.outcome);
  res.json({
    open: open.map(row), closed: known.filter((c) => c.outcome).map(row),
    // The portal only suggests. Whether a child needs a plan is the teacher's decision.
    suggested: missed.filter((a) => !open.some((c) => c.student._id.equals(a.student.id))),
  });
});

support.post('/classes/:id/children/:studentId/support', async (req, res) => {
  const { room, student } = await childOf(req, planClass);
  const { kind } = req.body;
  if (!STEPS.includes(kind)) throw bad('Choose what you did');
  const now = clock.now();
  const step = { kind, note: str(req.body.note, 'Note', { optional: true, max: 300 }), by: req.user.name, at: now };
  const saved = await SupportCase.findOneAndUpdate(
    { student: student._id, outcome: null },
    { $push: { steps: { $each: [step], $slice: -50 } }, $set: { lastStepAt: now, classroom: room._id }, $setOnInsert: { openedAt: now } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  res.status(201).json(caseView(saved));
});

support.put('/classes/:id/children/:studentId/support', async (req, res) => {
  const { student } = await childOf(req, planClass);
  if (!OUTCOMES.includes(req.body.outcome)) throw bad('Choose how it ended');
  const closed = await SupportCase.updateOne({ student: student._id, outcome: null }, { $set: { outcome: req.body.outcome, closedAt: clock.now() } });
  if (!closed.matchedCount) throw notFound('This child has no open plan');
  res.json({ ok: true });
});
