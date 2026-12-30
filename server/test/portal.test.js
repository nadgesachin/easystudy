import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { Phone, setTime, startApp } from './helpers.js';
import mongoose from 'mongoose';
import { config } from '../src/config.js';
import { School, ClassRoom, Homework, LuckyCheck, Parent, SignOff, Student, User } from '../src/models.js';
import { statusOf, dayStatus } from '../src/status.js';
import { nextSchoolDay, today, weekStart } from '../src/dates.js';

// Wednesday 23 Dec 2026, 6 PM in India. The next due day is Thursday the 24th.
const WED_EVENING = '2026-12-23T12:30:00Z';
const THU_7_59 = '2026-12-24T02:29:00Z';
const THU_8_00 = '2026-12-24T02:30:00Z';
const THU = '2026-12-24';

let app; let teacher; let other; let admin; let roomA; let roomB;
before(async () => {
  setTime(WED_EVENING);
  app = await startApp();
  [teacher, other, admin] = await Promise.all(['teacher', 'teacher2', 'admin'].map((n) => app.signIn(`${n}@demo.test`)));
  [roomA, roomB] = await Promise.all([ClassRoom.findOne({ grade: '5' }), ClassRoom.findOne({ grade: '4' })]);
  // Most checks here read one child's status off the panel, so the names are on. The usual setting has its own test.
  await ClassRoom.updateOne({ _id: roomA._id }, { panelNames: true });
});
after(() => app.stop());

async function invite(rollNo) {
  const student = await Student.findOne({ classroom: roomA._id, rollNo });
  const parent = await Parent.findOne({ students: student._id });
  const { body } = await teacher.post(`/api/parents/${parent.id}/invite`).expect(200);
  return { student, parent, token: body.url.split('/').pop() };
}

async function join(rollNo, phone = new Phone()) {
  const { student, parent, token } = await invite(rollNo);
  const agent = app.client();
  const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true }).expect(200);
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response: phone.register(body.options) }).expect(200);
  return { agent, phone, student, parent, token };
}

async function answersFor(room, dueOn, answer = 'self', reason) {
  return (await Homework.find({ classroom: room._id, dueOn })).map((h) => ({ homeworkId: h.id, answer, reason }));
}

async function signOff({ agent, phone, student }, answers) {
  const { body } = await agent.post('/api/parent/signoff/options').send({ studentId: student.id, dueOn: THU, answers }).expect(200);
  return agent.post('/api/parent/signoff/verify').send({ challengeId: body.challengeId, response: phone.scan(body.options) });
}

const panelStatus = async (rollNo, day = THU) =>
  (await teacher.get(`/api/classes/${roomA.id}/panel?day=${day}`)).body.students.find((s) => s.rollNo === rollNo).status;

test('dates follow India time and skip Sunday', () => {
  setTime('2026-12-23T18:29:00Z');
  assert.equal(today(), '2026-12-23');
  setTime('2026-12-23T18:30:00Z');
  assert.equal(today(), '2026-12-24');
  setTime(WED_EVENING);
  assert.equal(nextSchoolDay('2026-12-26'), '2026-12-28');
  assert.equal(weekStart('2026-12-27'), '2026-12-21');
});

test('the teacher’s mark wins over the parent’s answer', () => {
  assert.equal(statusOf(null), 'unsigned');
  assert.equal(statusOf({ answer: 'helped' }), 'done');
  assert.equal(statusOf({ answer: 'self', teacherMark: 'not_done' }), 'not_done');
  assert.equal(statusOf({ answer: 'not_done', teacherMark: 'excused' }), 'excused');
  assert.equal(dayStatus(['done', 'unsigned']), 'unsigned');
  assert.equal(dayStatus(['done', 'excused']), 'done');
});

test('a teacher cannot open or change another class', async () => {
  const homework = await Homework.findOne({ classroom: roomA._id });
  const student = await Student.findOne({ classroom: roomA._id });
  const parent = await Parent.findOne({ students: student._id });
  const a = roomA.id;
  await other.get(`/api/classes/${a}`).expect(404);
  await other.get(`/api/classes/${a}/students`).expect(404);
  await other.get(`/api/classes/${a}/panel`).expect(404);
  await other.get(`/api/homework/${homework.id}`).expect(404);
  await other.put(`/api/homework/${homework.id}/marks/${student.id}`).send({ mark: 'verified' }).expect(404);
  await other.post(`/api/parents/${parent.id}/invite`).expect(404);
  await other.delete(`/api/parents/${parent.id}/passkeys`).expect(404);
  await other.post(`/api/classes/${a}/lucky`).send({ day: '2026-12-23' }).expect(404);
  await teacher.get(`/api/classes/${roomB.id}`).expect(404);
});

test('pages need the right sign-in', async () => {
  const guest = app.client();
  await guest.get('/api/classes').expect(401);
  await guest.get('/api/parent/home').expect(401);
  await guest.get('/api/admin/schools').expect(401);
  await teacher.get('/api/admin/schools').expect(403);
  await guest.post('/api/auth/login').send({ email: { $gt: '' }, password: 'x' }).expect(400);
  await guest.post('/api/auth/login').send({ email: 'teacher@demo.test', password: 'wrong' }).expect(401);
});

test('admin can add a teacher and a class, and sync does not duplicate schools', async () => {
  const before = (await admin.get('/api/admin/schools')).body;
  await admin.post('/api/admin/schools/sync').expect(200);
  assert.equal((await admin.get('/api/admin/schools')).body.length, before.length);
  const url = `/api/admin/schools/${before[2].id}`;
  const { body } = await admin.post(`${url}/teachers`).send({ name: 'New', email: 'new@demo.test', password: 'longenough' }).expect(201);
  await admin.post(`${url}/classes`).send({ grade: '3', section: 'c', teacherId: body.id }).expect(201);
  await admin.post(`${url}/classes`).send({ grade: '3', section: 'C', teacherId: body.id }).expect(409);
});

test('a QR code works once and needs consent', async () => {
  const { token } = await invite(1);
  await app.client().post(`/api/invite/${token}/options`).send({}).expect(400);
  const joined = await join(1);
  await app.client().get(`/api/invite/${joined.token}`).expect(404);
  await app.client().get(`/api/invite/${token}`).expect(404); // an older QR stops working too
  await teacher.post(`/api/parents/${joined.parent.id}/invite`).expect(400);
});

test('a phone that skips the face or fingerprint check is refused', async () => {
  const { token } = await invite(2);
  const agent = app.client();
  const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true });
  const response = new Phone({ userVerified: false }).register(body.options);
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response }).expect(400);
});

test('a parent signs a whole day with one scan', async () => {
  const p = await join(3);
  await p.agent.post('/api/parent/signoff/options')
    .send({ studentId: p.student.id, dueOn: THU, answers: (await answersFor(roomA, THU)).slice(1) }).expect(400);
  assert.equal(await panelStatus(3), 'unsigned');
  await signOff(p, await answersFor(roomA, THU)).then((r) => assert.equal(r.status, 200));
  assert.equal(await panelStatus(3), 'done');
  await signOff(p, await answersFor(roomA, THU, 'not_done', 'not_understood')); // changing the answer before 8 AM
  assert.equal(await panelStatus(3), 'not_done');
  const list = (await teacher.get(`/api/classes/${roomA.id}/homework`)).body;
  assert.equal(list.find((h) => h.dueOn === THU).confused, 1);
});

test('wrong, copied and reused sign-offs are refused', async () => {
  const p = await join(4);
  const q = await join(5);
  const answers = await answersFor(roomA, THU);
  const body = { studentId: p.student.id, dueOn: THU, answers };
  await q.agent.post('/api/parent/signoff/options').send(body).expect(404); // someone else's child

  const ask = async () => (await p.agent.post('/api/parent/signoff/options').send(body)).body;
  const send = (agent, challengeId, response) => agent.post('/api/parent/signoff/verify').send({ challengeId, response });

  let c = await ask();
  await send(p.agent, c.challengeId, q.phone.scan(c.options)).expect(400); // another person's phone
  c = await ask();
  await send(q.agent, c.challengeId, q.phone.scan(c.options)).expect(400); // another person's request
  c = await ask();
  p.phone.origin = 'http://evil.test';
  await send(p.agent, c.challengeId, p.phone.scan(c.options)).expect(400); // a look-alike site
  p.phone.origin = 'http://localhost:4000';
  c = await ask();
  p.phone.userVerified = false;
  await send(p.agent, c.challengeId, p.phone.scan(c.options)).expect(400); // no face or fingerprint
  p.phone.userVerified = true;
  assert.equal(await SignOff.countDocuments({ student: p.student._id, parent: p.parent._id }), 0);

  c = await ask();
  const good = p.phone.scan(c.options);
  await send(p.agent, c.challengeId, good).expect(200);
  await send(p.agent, c.challengeId, good).expect(400); // the same scan twice
});

test('sign-off closes at 8 AM, even for a request started before', async () => {
  const p = await join(6);
  const body = { studentId: p.student.id, dueOn: THU, answers: await answersFor(roomA, THU) };
  setTime(THU_7_59);
  const { body: c } = await p.agent.post('/api/parent/signoff/options').send(body).expect(200);
  setTime(THU_8_00);
  await p.agent.post('/api/parent/signoff/verify').send({ challengeId: c.challengeId, response: p.phone.scan(c.options) }).expect(409);
  await p.agent.post('/api/parent/signoff/options').send(body).expect(409);
  const { children } = (await p.agent.get('/api/parent/home')).body;
  assert.ok(children[0].pending.some((x) => x.dueOn === THU), 'missed work stays on the pending list');
  setTime(WED_EVENING);
});

test('sign in again, second child, and a removed phone', async () => {
  const p = await join(7);
  const again = app.client();
  const { body: c } = await again.post('/api/parent/login/options').expect(200);
  await again.post('/api/parent/login/verify').send({ challengeId: c.challengeId, response: p.phone.scan(c.options) }).expect(200);

  const { token } = await invite(8);
  await again.post(`/api/invite/${token}/claim`).send({ consent: true }).expect(200);
  assert.equal((await again.get('/api/parent/home')).body.children.length, 2);

  await teacher.delete(`/api/parents/${p.parent.id}/passkeys`).expect(200);
  await again.get('/api/parent/home').expect(401);
});

test('lucky check picks three finished children once, and a failed check counts as not done', async () => {
  const day = '2026-12-23';
  const url = `/api/classes/${roomA.id}/lucky`;
  await teacher.post(url).send({ day: THU }).expect(400); // sign-off still open
  const [first, second] = await Promise.all([teacher.post(url).send({ day }), teacher.post(url).send({ day })]);
  assert.equal(first.body.length, 3);
  assert.deepEqual(first.body.map((s) => s.id), second.body.map((s) => s.id));
  assert.equal(await LuckyCheck.countDocuments({ classroom: roomA._id, day }), 1);
  const pick = first.body[0];
  assert.equal(pick.status, 'done');
  await teacher.put(`${url}/${pick.id}`).send({ day, result: 'failed' }).expect(200);
  assert.equal(await panelStatus(pick.rollNo, day), 'not_done');
  await teacher.put(`${url}/${pick.id}`).send({ day, result: 'passed' }).expect(200);
  assert.equal(await panelStatus(pick.rollNo, day), 'done');
  const outsider = await Student.findOne({ classroom: roomA._id, _id: { $nin: first.body.map((s) => s.id) } });
  await teacher.put(`${url}/${outsider.id}`).send({ day, result: 'failed' }).expect(404);
});

test('the panel says how many have not finished, and who only if the class teacher wants it', async () => {
  const url = `/api/classes/${roomA.id}`;
  const day = '2026-12-23';
  // Not one of the lucky names: those were called out in class, so they stay on the screen.
  const { picks } = await LuckyCheck.findOne({ classroom: roomA._id, day });
  const kid = await Student.findOne({ classroom: roomA._id, _id: { $nin: picks.map((p) => p.student) }, rollNo: { $gte: 9 } });
  await teacher.put(`${url}/check/${kid.id}`).send({ day, mark: 'not_done' }).expect(200);
  const settings = (await teacher.get(url).expect(200)).body;
  const save = (panelNames) => teacher.put(`${url}/settings`).send({ target: settings.goal.target, reward: settings.goal.reward, activities: settings.activities, panelNames }).expect(200);
  const panel = async () => (await teacher.get(`${url}/panel?day=${day}`).expect(200)).body;
  await save(false);
  const hidden = await panel();
  assert.ok(hidden.counts.not_done > 0);
  assert.equal(hidden.students.length, hidden.counts.done);
  assert.ok(hidden.students.every((s) => s.status === 'done'));
  assert.ok(!JSON.stringify(hidden).includes(kid.name));
  // A lucky check that failed is not shown to the class either.
  const [pick] = (await teacher.post(`${url}/lucky`).send({ day }).expect(200)).body;
  const after = (await teacher.put(`${url}/lucky/${pick.id}`).send({ day, result: 'failed' }).expect(200)).body;
  assert.deepEqual(after.lucky.find((s) => s.id === pick.id), { id: pick.id, name: pick.name, rollNo: pick.rollNo, result: null });
  await teacher.put(`${url}/lucky/${pick.id}`).send({ day, result: 'passed' }).expect(200);
  await save(true);
  assert.equal((await panel()).students.find((s) => s.id === kid.id).status, 'not_done');
  await teacher.put(`${url}/check/${kid.id}`).send({ day, mark: null }).expect(200);
});

test('the panel never carries reasons or parent details', async () => {
  const { body } = await teacher.get(`/api/classes/${roomA.id}/panel`).expect(200);
  assert.equal(body.day, '2026-12-23');
  for (const s of body.students) assert.deepEqual(Object.keys(s).sort(), ['id', 'name', 'rollNo', 'status']);
  assert.ok(!JSON.stringify(body).includes('not_understood'));
});

test('homework: add with a file, block fakes, keep signed work', async () => {
  const url = `/api/classes/${roomB.id}/homework`;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
  const base = (r) => r.field('subject', 'EVS').field('title', 'Draw a tree').field('dueOn', THU);
  await base(other.post(url)).attach('file', Buffer.from('<script>'), { filename: 'x.png', contentType: 'image/png' }).expect(400);
  await base(other.post(url)).attach('file', png, { filename: 'पेड़.png', contentType: 'image/png' }).expect(201);
  await other.post(url).send({ subject: 'EVS', title: 'Old', dueOn: '2026-12-22' }).expect(400);
  const saved = await Homework.findOne({ classroom: roomB._id });
  await other.get(`/api/files/${saved.file}`).expect(200).expect('Content-Type', /image\/png/);
  await teacher.get(`/api/files/${saved.file}`).expect(404);
  const p = await join(9);
  await p.agent.get(`/api/files/${saved.file}`).expect(404);
  await other.delete(`/api/homework/${saved.id}`).expect(200);
  const signed = await SignOff.findOne({ via: 'dummy' });
  await teacher.delete(`/api/homework/${signed.homework}`).expect(400);
});

test('children who often miss homework show up only for the teacher', async () => {
  const { alerts } = (await teacher.get(`/api/classes/${roomA.id}`)).body;
  assert.ok(alerts.length > 0);
  assert.ok(alerts.every((a) => a.missed >= 3));
});

test('schools come from the portal database without changing it', async () => {
  const portal = mongoose.connection.useDb('dnh_portal').collection('schools');
  await portal.insertMany([
    { name: 'Govt. School Naroli', udiseCode: '26010100101', block: 'Naroli', district: 'DNH', isActive: true, principalName: 'Private' },
    { name: 'C.P.S. Dapada', isActive: true },
    { name: (await School.findById(roomA.school)).name, udiseCode: '26010100103', isActive: true },
    { name: 'Merged School', udiseCode: '26010100102', isActive: false },
  ]);
  const snapshot = JSON.stringify(await portal.find().toArray());
  const withLogin = await School.create({ name: 'Login Only', code: 'L-1', source: 'list' });
  await User.create({ name: 'School admin', email: 'l-1@easystudy.local', role: 'school', school: withLogin._id, passwordHash: 'x'.repeat(60) });
  config.portalMongoUri = `mongodb://${mongoose.connection.host}:${mongoose.connection.port}/`;
  config.portalDbName = 'dnh_portal';
  try {
    for (let i = 0; i < 2; i += 1) {
      const { body } = await admin.post('/api/admin/schools/sync').expect(200);
      assert.deepEqual(body, { source: 'portal', count: 3 });
    }
    const saved = await School.find({ source: 'portal' }).lean();
    assert.equal(saved.length, 3);
    assert.ok(!JSON.stringify(saved).includes('Private'));
    assert.equal(JSON.stringify(await portal.find().toArray()), snapshot);
    assert.equal((await School.findById(roomA.school)).code, '26010100103', 'a school in use keeps its classes and gets its real code');
    assert.ok(await School.exists({ _id: roomB.school }), 'a listed school in use stays even if the portal does not have it');
    assert.equal(await School.countDocuments({ source: 'list', _id: { $nin: [...await ClassRoom.distinct('school'), withLogin._id] } }), 0);
    assert.ok(await School.exists({ _id: withLogin._id }), 'a school that has a login stays');
  } finally {
    config.portalMongoUri = '';
    config.portalDbName = '';
  }
});
