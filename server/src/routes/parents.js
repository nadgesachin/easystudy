import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ANSWERS, Homework, HomeworkFile, Notice, PagePhoto, Parent, REASONS, SignOff, STAFF, Student } from '../models.js';
import { bad, endSession, HttpError, id, isObject, need, notFound, ownClass, startSession, str, visitor } from '../http.js';
import { config } from '../config.js';
import { addDays, clock, closesAt, isDay, isOpen, today } from '../dates.js';
import { beforeJoining, className, dayStatus, statusOf } from '../status.js';
import { authenticationOptions, registrationOptions, verifyAuthentication, verifyRegistration } from '../passkeys.js';
import { isPushAddress, notify, reminderOn } from '../reminder.js';
import { hashToken } from './classes.js';
import { childProgress } from '../progress.js';

export const parents = Router();
const PARENT_DAYS = 60;
const PENDING_DAYS = 30;
const NOTICE_DAYS = 14;
const PAST_DAYS = 6;
const EXPLAINED_DAYS = 3;

const signIn = (res, parent, credentialId) =>
  startSession(res, 'parent', { sub: parent.id, cid: credentialId }, PARENT_DAYS);

/* Registration, from the QR code the teacher shows */

// High enough for a parents' meeting where every phone is on the school's Wi-Fi.
const invited = rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, keyGenerator: visitor, standardHeaders: true, legacyHeaders: false });

async function findInvite(token) {
  const parent = await Parent.findOne({
    'invite.tokenHash': hashToken(String(token)), 'invite.expiresAt': { $gt: new Date() },
  });
  if (!parent) throw new HttpError(404, 'invite_invalid', 'This QR code has expired or was already used');
  return parent;
}

const childrenOf = (parent) => Student.find({ _id: { $in: parent.students } })
  .populate({ path: 'classroom', populate: { path: 'school', select: 'name' } });

parents.get('/invite/:token', invited, async (req, res) => {
  const parent = await findInvite(req.params.token);
  const children = await childrenOf(parent);
  res.json({
    name: parent.name, relation: parent.relation, signedInAs: req.parent?.name ?? null,
    children: children.map((c) => ({ name: c.name, className: className(c.classroom), school: c.classroom.school.name })),
  });
});

parents.post('/invite/:token/options', invited, async (req, res) => {
  if (req.body.consent !== true) throw bad('Consent is needed to register', 'consent');
  res.json(await registrationOptions(await findInvite(req.params.token)));
});

parents.post('/invite/:token/verify', invited, async (req, res) => {
  const parent = await findInvite(req.params.token);
  const passkey = await verifyRegistration(parent, req.body);
  // Matching on the token again means two people cannot use the same QR code.
  const saved = await Parent.updateOne(
    { _id: parent._id, 'invite.tokenHash': parent.invite.tokenHash },
    { $push: { passkeys: passkey }, $set: { consentAt: new Date() }, $unset: { invite: 1 } },
  );
  if (!saved.modifiedCount) throw new HttpError(404, 'invite_invalid', 'This QR code was already used');
  signIn(res, parent, passkey.credentialId);
  res.json({ ok: true });
});

/** A signed-in parent scanning a second child's QR code gets both children in one place. */
parents.post('/invite/:token/claim', invited, need('parent'), async (req, res) => {
  if (req.body.consent !== true) throw bad('Consent is needed to register', 'consent');
  const invite = await findInvite(req.params.token);
  if (invite._id.equals(req.parent._id)) throw bad('This child is already added');
  const taken = await Parent.findOneAndDelete({ _id: invite._id, 'invite.tokenHash': invite.invite.tokenHash });
  if (!taken) throw new HttpError(404, 'invite_invalid', 'This QR code was already used');
  await Parent.updateOne({ _id: req.parent._id }, { $addToSet: { students: { $each: taken.students } }, $set: { consentAt: new Date() } });
  res.json({ ok: true });
});

/* Sign in */

parents.post('/parent/login/options', async (_req, res) => res.json(await authenticationOptions('login')));

parents.post('/parent/login/verify', async (req, res) => {
  const { parent, credentialId } = await verifyAuthentication('login', req.body);
  signIn(res, parent, credentialId);
  res.json({ ok: true });
});

/* Homework and sign-off */

parents.get('/parent/home', need('parent'), async (req, res) => {
  const children = await childrenOf(req.parent);
  const now = today();
  const homework = await Homework.find({
    classroom: { $in: children.map((c) => c.classroom._id) }, dueOn: { $gte: addDays(now, -PENDING_DAYS) },
  }).sort('dueOn createdAt _id').lean();
  const signOffs = await SignOff.find({
    homework: { $in: homework.map((h) => h._id) }, student: { $in: children.map((c) => c._id) },
  }).lean();

  const photos = await PagePhoto.find({ student: { $in: children.map((c) => c._id) } }).select('homework student').lean();

  const notices = await Notice.find({
    classroom: { $in: children.map((c) => c.classroom._id) }, createdAt: { $gt: new Date(Date.now() - NOTICE_DAYS * 86400000) },
  }).sort('-createdAt').lean();

  res.json({
    name: req.parent.name,
    children: children.map((child) => {
      const days = {};
      const pending = [];
      const past = {};
      const explained = [];
      for (const h of homework.filter((x) => x.classroom.equals(child.classroom._id))) {
        const so = signOffs.find((s) => s.homework.equals(h._id) && s.student.equals(child._id));
        if (!so && !isOpen(h.dueOn) && beforeJoining(h, child)) continue;
        const status = statusOf(so);
        const item = { id: h._id, version: h.updatedAt.getTime(), subject: h.subject, title: h.title, details: h.details, file: h.file ?? null, dueOn: h.dueOn, status, minutes: h.minutes ?? null, ask: h.ask ?? '' };
        if (so?.explainedAt > new Date(clock.now() - EXPLAINED_DAYS * 86400000)) explained.push({ id: h._id, subject: h.subject, title: h.title, stuck: so.stuck ?? '', at: so.explainedAt });
        if (isOpen(h.dueOn)) {
          days[h.dueOn] ??= { dueOn: h.dueOn, closesAt: closesAt(h.dueOn), items: [] };
          days[h.dueOn].items.push({ ...item, answer: so?.answer ?? null, reason: so?.reason ?? null, stuck: so?.stuck ?? '', signedAt: so?.signedAt ?? null, photo: photos.find((p) => p.homework.equals(h._id) && p.student.equals(child._id))?._id ?? null });
        } else {
          (past[h.dueOn] ??= []).push(status);
          // Work missed while ill or absent reaches the parent by itself, so the child can catch up.
          const away = so?.teacherMark === 'absent' || (!so?.teacherMark && so?.reason === 'ill');
          if (status === 'not_done' || status === 'unsigned' || away) pending.push({ ...item, away });
        }
      }
      return {
        id: child.id, name: child.name, className: className(child.classroom), school: child.classroom.school.name, photos: Boolean(child.classroom.photos),
        free: (child.classroom.freeDays ?? []).filter(isOpen).sort(),
        days: Object.values(days), pending: pending.reverse(), explained: explained.reverse(),
        past: Object.entries(past).slice(-PAST_DAYS).map(([dueOn, statuses]) => ({ dueOn, status: dayStatus(statuses) })),
        // A message about one child goes to that child's parents only.
        notices: notices.filter((n) => n.classroom.equals(child.classroom._id) && (!n.student || n.student.equals(child._id)))
          .map((n) => ({ id: n._id, text: n.text, by: n.by, at: n.createdAt, private: Boolean(n.student), seen: (n.seenBy ?? []).some((p) => p.equals(req.parent._id)) })),
      };
    }),
  });
});

/** The parent opened the messages of this child. The teacher sees how many families have read them. */
parents.post('/parent/children/:id/seen', need('parent'), async (req, res) => {
  const studentId = id(req.params.id, 'student');
  if (!req.parent.students.some((s) => s.equals(studentId))) throw notFound('Student not found');
  const { classroom } = await Student.findById(studentId);
  await Notice.updateMany({ classroom, student: { $in: [null, studentId] } }, { $addToSet: { seenBy: req.parent._id } });
  res.json({ ok: true });
});

parents.get('/parent/children/:id/progress', need('parent'), async (req, res) => {
  const studentId = id(req.params.id, 'student');
  if (!req.parent.students.some((s) => s.equals(studentId))) throw notFound('Student not found');
  res.json(await childProgress(await Student.findById(studentId)));
});

const changed = () => new HttpError(409, 'changed', 'The teacher changed the homework. Please look again and sign.');

parents.post('/parent/signoff/options', need('parent'), async (req, res) => {
  const { dueOn, answers } = req.body;
  const studentId = id(req.body.studentId, 'student');
  if (!req.parent.students.some((s) => s.equals(studentId))) throw notFound('Student not found');
  if (!isDay(dueOn)) throw bad('Day is not valid');
  if (!isOpen(dueOn)) throw new HttpError(409, 'closed', 'Sign-off for this day has closed');
  const student = await Student.findById(studentId);
  const homework = await Homework.find({ classroom: student.classroom, dueOn });
  if (!homework.length) throw notFound('No homework for this day');

  // One scan signs the whole day, so every subject needs an answer.
  const given = new Map((Array.isArray(answers) ? answers : []).map((a) => [String(a?.homeworkId), a]));
  const signed = homework.map((h) => {
    const a = given.get(h.id);
    // What the parent has on the screen must be what the teacher has now.
    if (a?.version !== undefined && a.version !== h.updatedAt.getTime()) throw changed();
    if (!ANSWERS.includes(a?.answer)) throw bad('Answer every subject before signing', 'incomplete');
    if (a.answer === 'not_done' && !REASONS.includes(a.reason)) throw bad('Choose a reason', 'incomplete');
    return { homeworkId: h.id, version: h.updatedAt.getTime(), answer: a.answer, reason: a.answer === 'not_done' ? a.reason : null,
      stuck: a.answer === 'not_done' && a.reason === 'not_understood' ? str(a.stuck, 'Question', { optional: true, max: 80 }) : '' };
  });
  res.json(await authenticationOptions('signoff', {
    parent: req.parent, payload: { studentId, dueOn, answers: signed },
  }));
});

parents.post('/parent/signoff/verify', need('parent'), async (req, res) => {
  const { payload, credentialId } = await verifyAuthentication('signoff', req.body, req.parent._id);
  if (!isOpen(payload.dueOn)) throw new HttpError(409, 'closed', 'Sign-off for this day has closed');
  // The sign belongs to the text the parent saw. If the teacher changed it meanwhile, they look again.
  const current = new Map((await Homework.find({ _id: { $in: payload.answers.map((a) => a.homeworkId) } }).select('updatedAt').lean()).map((h) => [String(h._id), h.updatedAt.getTime()]));
  if (payload.answers.some((a) => current.get(a.homeworkId) !== a.version)) throw changed();
  // An explanation counts only for the question it answered. Another question is a new doubt.
  const before = new Map((await SignOff.find({ homework: { $in: payload.answers.map((a) => a.homeworkId) }, student: payload.studentId }).lean()).map((s) => [String(s.homework), s]));
  const sameDoubt = (a) => a.reason === 'not_understood' && before.get(a.homeworkId)?.reason === 'not_understood' && (before.get(a.homeworkId).stuck ?? '') === (a.stuck ?? '');
  const signedAt = new Date();
  await SignOff.bulkWrite(payload.answers.map(({ homeworkId, answer, reason, stuck }) => ({
    updateOne: {
      filter: { homework: homeworkId, student: payload.studentId },
      update: {
        $set: { answer, via: 'passkey', parent: req.parent._id, credentialId, signedAt, ...(reason && { reason }), ...(stuck && { stuck }) },
        // Saying it is done again after an explanation also ends the doubt.
        $unset: { ...(!reason && { reason: 1 }), ...(!stuck && { stuck: 1 }), ...(!sameDoubt({ homeworkId, reason, stuck }) && { explainedAt: 1 }) },
      },
      upsert: true,
    },
  })));
  res.json({ signedAt });
});

/**
 * The parent takes back their consent: phones, keys, reminders and photos go at once, and nothing here points to them any more.
 * The homework record belongs to the child and the school, so it stays; the paper diary takes over.
 */
parents.delete('/parent/me', need('parent'), async (req, res) => {
  const { _id } = req.parent;
  await Parent.updateOne({ _id }, { $set: { passkeys: [], push: [] }, $unset: { consentAt: 1, invite: 1, remindedOn: 1 } });
  await Promise.all([SignOff.updateMany({ parent: _id }, { $unset: { parent: 1, credentialId: 1 } }), Notice.updateMany({ seenBy: _id }, { $pull: { seenBy: _id } }), PagePhoto.deleteMany({ parent: _id })]);
  endSession(res, 'parent');
  res.json({ ok: true });
});

/* Evening reminder */

const MAX_PHONES = 5;

parents.get('/parent/reminder', need('parent'), (req, res) => {
  res.json({ key: reminderOn() ? config.push.publicKey : null, time: config.reminderTime, phones: req.parent.push.map((p) => p.endpoint) });
});

parents.post('/parent/reminder', need('parent'), async (req, res) => {
  if (!reminderOn()) throw new HttpError(503, 'reminder_off', 'Reminders are not set up yet');
  const { endpoint, keys, lang } = req.body;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !isPushAddress(endpoint) || !isObject(keys)) throw bad('This phone cannot get reminders');
  const phone = {
    endpoint, lang: lang === 'hi' ? 'hi' : 'en',
    keys: { p256dh: str(keys.p256dh, 'Key', { max: 200 }), auth: str(keys.auth, 'Key', { max: 100 }) },
  };
  // One phone reminds one parent, even if someone else used it before.
  await Parent.updateMany({ 'push.endpoint': endpoint }, { $pull: { push: { endpoint } } });
  await Parent.updateOne({ _id: req.parent._id }, { $push: { push: { $each: [phone], $slice: -MAX_PHONES } } });
  res.json({ sent: await notify(req.parent._id, phone, 'started') });
});

parents.delete('/parent/reminder', need('parent'), async (req, res) => {
  await Parent.updateOne({ _id: req.parent._id }, { $pull: { push: { endpoint: str(req.body.endpoint, 'Phone', { max: 1000 }) } } });
  res.json({ ok: true });
});

/* Homework attachments, for parents of that class and its teacher */

parents.get('/files/:id', need('parent', ...STAFF), async (req, res) => {
  const file = await HomeworkFile.findById(id(req.params.id));
  if (!file) throw notFound('File not found');
  const isParent = req.parent && await Student.exists({ _id: { $in: req.parent.students }, classroom: file.classroom });
  if (!isParent) {
    if (!req.user) throw notFound('File not found');
    await ownClass(req, file.classroom);
  }
  res.set({
    'Content-Type': file.mime,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'Cache-Control': 'private, max-age=3600',
  });
  res.send(file.data);
});
