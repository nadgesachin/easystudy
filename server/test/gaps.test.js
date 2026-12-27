import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { Phone, setTime, startApp } from './helpers.js';
import { config } from '../src/config.js';
import { ClassRoom, Homework, Parent, SignOff, Student } from '../src/models.js';
import { transport } from '../src/reminder.js';
import { statusOf } from '../src/status.js';

const DUE = '2026-12-24';
const EVENING = '2026-12-23T18:00:00+05:30';
const MORNING = '2026-12-24T09:00:00+05:30';
let app; let teacher; let other; let admin; let room; let kids; let work;
const sent = [];
before(async () => {
  setTime(EVENING);
  app = await startApp();
  Object.assign(config.push, { publicKey: 'public', privateKey: 'private' });
  transport.send = async (to, body) => { sent.push({ to: to.endpoint, ...JSON.parse(body) }); };
  [teacher, other, admin] = await Promise.all(['teacher', 'teacher2', 'admin'].map((n) => app.signIn(`${n}@demo.test`)));
  room = await ClassRoom.findOne({ grade: '5' });
  kids = await Student.find({ classroom: room._id }).sort('rollNo');
  work = await Homework.find({ classroom: room._id, dueOn: DUE }).sort('createdAt');
});
after(() => app.stop());
const url = (path = '') => `/api/classes/${room.id}${path}`;

async function family(kid) {
  const parent = await Parent.findOne({ students: kid._id });
  const token = (await teacher.post(`/api/parents/${parent.id}/invite`).expect(200)).body.url.split('/').pop();
  const agent = app.client();
  const phone = new Phone();
  const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true }).expect(200);
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response: phone.register(body.options) }).expect(200);
  const home = async () => (await agent.get('/api/parent/home').expect(200)).body.children[0];
  const start = async (answer = { answer: 'self' }) => {
    const [day] = (await home()).days;
    return (await agent.post('/api/parent/signoff/options').send({ studentId: kid.id, dueOn: day.dueOn, answers: day.items.map((i) => ({ homeworkId: i.id, ...answer })) }).expect(200)).body;
  };
  const finish = (s) => agent.post('/api/parent/signoff/verify').send({ challengeId: s.challengeId, response: phone.scan(s.options) });
  return { parent, agent, home, start, finish };
}

test('signed homework can be corrected while it is open, and the parent is asked again', async () => {
  const p = await family(kids[0]);
  await p.agent.post('/api/parent/reminder').send({ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'p', auth: 'a' }, lang: 'en' }).expect(200);
  sent.length = 0;
  await p.finish(await p.start()).expect(200);
  const [first] = work;
  const change = { subject: first.subject, title: 'Page 44, not 42', dueOn: DUE };
  assert.equal((await teacher.put(`/api/homework/${first.id}`).send(change).expect(400)).body.code, 'already_signed');
  assert.equal((await Homework.findById(first.id)).title, first.title);
  await teacher.put(`/api/homework/${first.id}`).send({ ...change, again: true }).expect(200);
  const items = (await p.home()).days[0].items;
  assert.equal(items.find((i) => i.id === first.id).title, change.title);
  for (const i of items) assert.equal(Boolean(i.signedAt), i.id !== first.id, i.subject);
  await new Promise((done) => { setTimeout(done, 50); });
  assert.deepEqual(sent.map((m) => m.kind), ['changed']);
  assert.ok(!JSON.stringify(sent).includes(kids[0].name.split(' ')[0]));

  // A sign started before the change is for the old text, so it does not count.
  const old = await p.start();
  await teacher.put(`/api/homework/${first.id}`).send({ ...change, title: 'Page 45' }).expect(200);
  assert.equal((await p.finish(old).expect(409)).body.code, 'changed');
  await p.finish(await p.start()).expect(200);

  // Work the teacher has checked stays as it is.
  await teacher.put(`/api/homework/${first.id}/marks/${kids[0].id}`).send({ mark: 'verified' }).expect(200);
  assert.equal((await teacher.put(`/api/homework/${first.id}`).send({ ...change, again: true }).expect(400)).body.code, 'checked');
  await teacher.put(`/api/homework/${first.id}/marks/${kids[0].id}`).send({ mark: null }).expect(200);
  setTime(MORNING);
  assert.equal((await teacher.delete(`/api/homework/${first.id}?again=1`).expect(400)).body.code, 'closed');
  setTime(EVENING);
});

test('ill is not "not done", and missed work reaches the parent', async () => {
  const p = await family(kids[1]);
  await p.finish(await p.start({ answer: 'not_done', reason: 'ill' })).expect(200);
  setTime(MORNING);
  const row = (await teacher.get(url('/check')).expect(200)).body.students.find((s) => s.id === kids[1].id);
  assert.deepEqual([row.status, row.items[0].reason], ['excused', 'ill']);
  const due = async () => (await p.home()).pending.filter((x) => x.dueOn === DUE);
  assert.deepEqual((await due()).map((x) => x.away), work.map(() => true));
  await teacher.put(url(`/check/${kids[1].id}`)).send({ day: DUE, mark: 'absent' }).expect(200);
  assert.equal((await due()).length, work.length);
  await teacher.put(url(`/check/${kids[1].id}`)).send({ day: DUE, mark: 'excused' }).expect(200);
  assert.equal((await due()).length, 0, 'excused means it need not be made up');
  assert.equal(statusOf({ answer: 'not_done', reason: 'ill', teacherMark: 'not_done' }), 'not_done');
  setTime(EVENING);
});

test('a missing sign is not counted against the child or the class', async () => {
  setTime(MORNING);
  const all = await Homework.find({ classroom: room._id }).lean();
  await SignOff.deleteMany({ homework: { $in: all.map((h) => h._id) } });
  const past = all.filter((h) => h.dueOn <= DUE);
  const say = (kid, answer) => SignOff.insertMany(past.map((h) => ({ homework: h._id, student: kid._id, answer, via: 'dummy' })));
  await say(kids[2], 'self');
  let info = (await teacher.get(url()).expect(200)).body;
  assert.deepEqual([info.goal.percent, info.goal.waiting, info.goal.reached], [100, true, false], 'one child alone never wins the reward');
  assert.deepEqual(info.alerts, []);
  assert.equal(info.silent.length, kids.length - 1);
  assert.equal(info.silent.find((a) => a.student.id === kids[1].id).phone, true);
  await say(kids[3], 'not_done');
  for (const kid of kids.slice(4, 14)) await say(kid, 'self');
  info = (await teacher.get(url()).expect(200)).body;
  assert.deepEqual([info.goal.percent, info.goal.reached], [92, true]);
  assert.deepEqual(info.alerts.map((a) => a.student.id), [kids[3].id]);
});

test('several signed diaries at once, without touching answers and marks', async () => {
  setTime(MORNING);
  const [a, b, c] = kids.slice(15, 18);
  await SignOff.deleteMany({ student: { $in: [a._id, b._id, c._id] } });
  await SignOff.create({ homework: work[0]._id, student: a._id, answer: 'not_done', reason: 'other', via: 'passkey' });
  await SignOff.create({ homework: work[0]._id, student: b._id, teacherMark: 'absent' });
  const send = (agent, studentIds) => agent.put(url('/diaries')).send({ day: DUE, studentIds });
  await send(other, [a.id]).expect(404);
  await send(teacher, []).expect(400);
  assert.equal((await send(teacher, [a.id, b.id]).expect(200)).body.marked, 2 * (work.length - 1));
  assert.equal((await SignOff.findOne({ homework: work[0]._id, student: a._id })).answer, 'not_done');
  assert.equal((await SignOff.findOne({ homework: work[0]._id, student: b._id })).teacherMark, 'absent');
  assert.equal(await SignOff.countDocuments({ student: c._id }), 0);
});

test('the teacher sees how many families opened a message', async () => {
  setTime(EVENING);
  const [p, q] = [await family(kids[5]), await family(kids[6])];
  await teacher.post(url('/notices')).send({ text: 'For all' }).expect(201);
  await teacher.post(url('/notices')).send({ text: 'For one', studentId: kids[5].id }).expect(201);
  const seen = async () => Object.fromEntries((await teacher.get(url('/notices')).expect(200)).body.notices.map((n) => [n.text, [n.seen, n.phones]]));
  const phones = await Parent.countDocuments({ 'passkeys.0': { $exists: true } });
  assert.deepEqual(await seen(), { 'For all': [0, phones], 'For one': [0, 1] });
  await q.agent.post(`/api/parent/children/${kids[6].id}/seen`).expect(200);
  assert.deepEqual(await seen(), { 'For all': [1, phones], 'For one': [0, 1] });
  await q.agent.post(`/api/parent/children/${kids[5].id}/seen`).expect(404);
  await p.agent.post(`/api/parent/children/${kids[5].id}/seen`).expect(200);
  assert.deepEqual(await seen(), { 'For all': [2, phones], 'For one': [1, 1] });
  assert.ok((await p.home()).notices.every((n) => n.seen));
});

test('a child moves to another class of the same school with the parents', async () => {
  const far = await ClassRoom.findOne({ _id: { $ne: room._id } });
  const next = await ClassRoom.create({ school: room.school, grade: '6', section: 'A', teacher: far.teacher });
  const kid = kids[19];
  const move = (agent, classId, rollNo = 1) => agent.put(`/api/students/${kid.id}/class`).send({ classId, rollNo });
  await move(teacher, next.id).expect(404); // not a class of this teacher
  await move(other, next.id).expect(404); // not a child of this teacher
  await move(admin, far.id).expect(400); // another school
  await Student.create({ classroom: next._id, name: 'Somebody', rollNo: 1 });
  await move(admin, next.id, 1).expect(409);
  await move(admin, next.id, 2).expect(200);
  assert.ok((await Student.findById(kid.id)).classroom.equals(next._id));
  assert.equal(await Parent.countDocuments({ students: kid._id }), 1);
});

test('a child who came later is not blamed for older homework, and keeps the old record', async () => {
  setTime(MORNING);
  const kid = await Student.findById(kids[19].id); // moved to 6-A above
  const next = await ClassRoom.findById(kid.classroom);
  await Homework.create({ classroom: next._id, subject: 'EVS', title: 'Before', assignedOn: '2026-12-21', dueOn: '2026-12-22' });
  const p = await (async () => {
    const parent = await Parent.findOne({ students: kid._id });
    const token = (await admin.post(`/api/parents/${parent.id}/invite`).expect(200)).body.url.split('/').pop();
    const agent = app.client(); const phone = new Phone();
    const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true }).expect(200);
    await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response: phone.register(body.options) }).expect(200);
    return agent;
  })();
  const mine = await Homework.findOne({ classroom: room._id, dueOn: '2026-12-22' });
  await SignOff.create({ homework: mine._id, student: kid._id, answer: 'self', via: 'passkey', signedAt: new Date() });
  const home = (await p.get('/api/parent/home').expect(200)).body.children[0];
  assert.deepEqual(home.pending, []);
  const progress = (await p.get(`/api/parent/children/${kid.id}/progress`).expect(200)).body;
  assert.equal(progress.days.find((d) => d.dueOn === '2026-12-22').status, 'done');
  assert.equal(progress.days.some((d) => d.status === 'unsigned'), false);
  const today = (await admin.get(`/api/admin/schools/${room.school}/today`).expect(200)).body;
  for (const c of today.classes) assert.ok((c.signed ?? 0) <= 100);
});

test('support notes are for the class teacher alone', async () => {
  const path = url(`/children/${kids[3].id}`);
  await teacher.post(`${path}/support`).send({ kind: 'talked', note: 'Private family note' }).expect(201);
  assert.match(JSON.stringify((await teacher.get(path).expect(200)).body), /Private family note/);
  const seen = (await admin.get(path).expect(200)).body;
  assert.ok(!JSON.stringify(seen).includes('Private'));
  assert.equal(seen.planOpen, true);
  await admin.get(url('/support')).expect(403);
  await admin.post(`${path}/support`).send({ kind: 'talked' }).expect(403);
  await admin.put(`${path}/support`).send({ outcome: 'better' }).expect(403);
});

test('a closed day stays closed, and a deleted homework says so', async () => {
  setTime(MORNING);
  const [, second] = work;
  await SignOff.deleteMany({ homework: second._id });
  await SignOff.create({ homework: second._id, student: kids[0]._id, answer: 'self', via: 'passkey' });
  const move = { subject: second.subject, title: second.title, dueOn: '2026-12-26', again: true };
  assert.equal((await teacher.put(`/api/homework/${second.id}`).send(move).expect(400)).body.code, 'closed');
  assert.equal(await SignOff.countDocuments({ homework: second._id }), 1);
  setTime(EVENING);
  sent.length = 0;
  await teacher.delete(`/api/homework/${second.id}?again=1`).expect(200);
  await new Promise((done) => { setTimeout(done, 50); });
  assert.deepEqual(sent.map((m) => m.kind), ['removed']);
});

test('another question after an explanation is a new doubt, and an old page cannot sign', async () => {
  setTime(EVENING);
  const p = await family(kids[8]);
  const stuck = async (text) => { await p.finish(await p.start({ answer: 'not_done', reason: 'not_understood', stuck: text })).expect(200); };
  const [{ items: [item], dueOn }] = (await p.home()).days;
  const explained = async () => Boolean((await SignOff.findOne({ homework: item.id, student: kids[8]._id })).explainedAt);
  await stuck('Q3');
  await teacher.post(`/api/homework/${item.id}/explained`).expect(200);
  await stuck('Q3');
  assert.equal(await explained(), true);
  await stuck('Q5');
  assert.equal(await explained(), false);
  const answers = (await p.home()).days[0].items.map((i) => ({ homeworkId: i.id, version: i.version - 1, answer: 'self' }));
  assert.equal((await p.agent.post('/api/parent/signoff/options').send({ studentId: kids[8].id, dueOn, answers }).expect(409)).body.code, 'changed');
});
