import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomInt } from 'node:crypto';
import { ClassRoom, Homework, LuckyCheck, Pairing, SignOff, STAFF } from '../models.js';
import { bad, HttpError, id, need, notFound, ownClass, startSession, str, visitor } from '../http.js';
import { addDays, clock, isDay, isOpen, today } from '../dates.js';
import { chatOn } from '../bot.js';
import { doubtsOf } from '../doubts.js';
import { classRecord, className, dayStatus, lastDueDay, weekGoal } from '../status.js';
import { hashToken } from './classes.js';

export const panel = Router();

const LUCKY_COUNT = 3;
const CODE_MINUTES = 10;
const PANEL_DAYS = 365;
const person = (s) => ({ id: s._id, name: s.name, rollNo: s.rollNo });

/* Connecting a classroom screen. It shows a code, the class teacher types it on their own phone,
   and no password is ever typed in front of the class. */

const pairing = (limit) => rateLimit({ windowMs: 15 * 60 * 1000, limit, keyGenerator: visitor, standardHeaders: true, legacyHeaders: false });

panel.post('/panel/pair', pairing(60), async (_req, res) => {
  const secret = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + CODE_MINUTES * 60000);
  for (let tries = 0; ; tries += 1) {
    const code = String(randomInt(1e6)).padStart(6, '0');
    try {
      await Pairing.create({ code, secretHash: hashToken(secret), expiresAt });
      return res.status(201).json({ code, secret, expiresAt });
    } catch (err) {
      if (err.code !== 11000 || tries > 5) throw err;
    }
  }
});

// One school's screens share one address, and each asks every few seconds.
panel.post('/panel/pair/check', pairing(6000), async (req, res) => {
  const found = await Pairing.findOne({ secretHash: hashToken(str(req.body.secret, 'Secret', { max: 100 })), expiresAt: { $gt: new Date() } });
  if (!found) throw new HttpError(404, 'code_old', 'This code is too old');
  if (!found.classroom) return res.json({ ready: false });
  // Deleting first means one code connects one screen.
  if (!(await Pairing.deleteOne({ _id: found._id })).deletedCount) throw new HttpError(404, 'code_old', 'This code is too old');
  const key = randomBytes(18).toString('base64url');
  await ClassRoom.updateOne({ _id: found.classroom }, { $push: { panels: { $each: [{ key, addedAt: new Date() }], $slice: -5 } } });
  startSession(res, 'panel', { sub: String(found.classroom), key }, PANEL_DAYS);
  res.json({ ready: true });
});

panel.get('/panel/me', (req, res) => res.json({ classId: req.panel?.id ?? null }));

/** The class of a connected screen, or a class this staff member reaches. */
export async function panelClass(req) {
  if (req.panel?.id === req.params.id) return req.panel;
  if (!req.user) throw notFound('Class not found');
  return ownClass(req, req.params.id);
}

const viewer = need(...STAFF, 'panel');

async function panelData(room, day) {
  const { students, homework, status } = await classRecord(room._id, day, day);
  const [lucky, goal, doubts] = await Promise.all([LuckyCheck.findOne({ classroom: room._id, day }).lean(), weekGoal(room, day), doubtsOf(room._id, day, day)]);
  const results = new Map((lucky?.picks ?? []).map((p) => [String(p.student), p.result ?? null]));
  // Only name, roll number and status go to the screen the whole class can see.
  const all = students.map((s) => ({ ...person(s), status: dayStatus(homework.map((h) => status(h, s))) }));
  const counts = { done: 0, not_done: 0, unsigned: 0, excused: 0 };
  for (const s of all) counts[s.status] += 1;
  // Unless the class teacher turned the names on, a child who has not finished is only a number here.
  const names = Boolean(room.panelNames);
  const rows = names ? all : all.filter((s) => s.status === 'done');
  const picked = (s) => (names ? { ...s, result: results.get(String(s.id)) } : { id: s.id, name: s.name, rollNo: s.rollNo, result: s.status === 'done' ? results.get(String(s.id)) : null });
  return {
    day, open: isOpen(day), className: className(room), school: room.school.name, goal, activities: room.activities,
    homework: homework.map((h) => ({ id: h._id, subject: h.subject, title: h.title })),
    // How many are stuck and on which question number. Never who, and never the parent's own words.
    doubts: doubts.filter((d) => !d.explained).map((d) => ({ id: d.id, subject: d.subject, title: d.title, count: d.count, questions: d.questions })),
    names, counts, students: rows,
    lucky: lucky ? all.filter((s) => results.has(String(s.id))).map(picked) : null,
  };
}

panel.get('/classes/:id/panel', viewer, async (req, res) => {
  const room = await panelClass(req);
  const asked = req.query.day;
  if (asked !== undefined && !isDay(asked)) throw bad('Day is not valid');
  const day = asked ?? (await lastDueDay(room._id));
  if (!day) return res.json({ day: null, className: className(room), school: room.school.name });
  const [before, after] = await Promise.all([
    lastDueDay(room._id, addDays(day, -1)),
    Homework.findOne({ classroom: room._id, dueOn: { $gt: day, $lte: today() } }).sort('dueOn').lean(),
  ]);
  res.json({ ...(await panelData(room, day)), previousDay: before, nextDay: after?.dueOn ?? null, chat: chatOn() });
});

const FIX_MINUTES = 10;

/** Children can reach the screen in the break, so without the teacher's own sign-in it changes the latest homework day only. */
const byScreen = (req) => req.panel?.id === req.params.id;
async function latestOnly(req, room, day) {
  if (byScreen(req) && day !== await lastDueDay(room._id)) throw new HttpError(403, 'past_day', 'Earlier days are changed on the teacher’s phone');
}

panel.post('/classes/:id/lucky', viewer, async (req, res) => {
  const room = await panelClass(req);
  const { day } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  await latestOnly(req, room, day);
  if (isOpen(day)) throw bad('Lucky check opens after sign-off closes', 'still_open');
  const pool = (await panelData(room, day)).students.filter((s) => s.status === 'done').map((s) => s.id);
  if (!pool.length) throw bad('No one has finished homework for this day', 'no_one');
  const picks = [];
  while (picks.length < LUCKY_COUNT && pool.length) picks.push({ student: pool.splice(randomInt(pool.length), 1)[0] });
  // $setOnInsert: pressing the button again shows the same names instead of re-rolling.
  await LuckyCheck.updateOne({ classroom: room._id, day }, { $setOnInsert: { picks } }, { upsert: true });
  res.json((await panelData(room, day)).lucky);
});

panel.put('/classes/:id/lucky/:studentId', viewer, async (req, res) => {
  const room = await panelClass(req);
  const { day, result } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  if (!['passed', 'failed'].includes(result)) throw bad('Result is not valid');
  await latestOnly(req, room, day);
  const student = id(req.params.studentId);
  const pick = (await LuckyCheck.findOne({ classroom: room._id, day }).lean())?.picks.find((p) => p.student.equals(student));
  if (!pick) throw notFound('This student was not picked');
  // A wrong tap can be put right at once, but nobody turns yesterday's result around on the screen.
  if (byScreen(req) && pick.result && pick.result !== result && !(clock.now() - pick.at < FIX_MINUTES * 60000)) {
    throw new HttpError(403, 'result_fixed', 'This result is changed on the teacher’s phone');
  }
  await LuckyCheck.updateOne({ classroom: room._id, day, 'picks.student': student }, { $set: { 'picks.$.result': result, 'picks.$.at': clock.now() } });
  const homework = await Homework.find({ classroom: room._id, dueOn: day }).lean();
  const mark = result === 'passed' ? 'verified' : 'not_done';
  // Leave subjects the teacher excused as they are.
  await SignOff.updateMany(
    { homework: { $in: homework.map((h) => h._id) }, student, teacherMark: { $nin: ['excused', 'absent'] } },
    { $set: { teacherMark: mark, markedAt: new Date() } },
  );
  res.json(await panelData(room, day));
});
