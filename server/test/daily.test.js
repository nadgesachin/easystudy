import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { parentAgent, setTime, startApp } from './helpers.js';
import { ClassRoom, Homework, Notice, Pairing, Parent, School, SignOff, Student, User } from '../src/models.js';

const DUE = '2026-12-24';
let app; let teacher; let other; let admin; let room; let school; let kids;
before(async () => {
  setTime('2026-12-24T09:00:00+05:30');
  app = await startApp();
  [teacher, other, admin] = await Promise.all(['teacher', 'teacher2', 'admin'].map((n) => app.signIn(`${n}@demo.test`)));
  room = await ClassRoom.findOne({ grade: '5' });
  school = `/api/admin/schools/${room.school}`;
  kids = await Student.find({ classroom: room._id }).sort('rollNo');
});
after(() => app.stop());
const url = (path = '') => `/api/classes/${room.id}${path}`;

/** Adds a teacher and signs them in with a password of their own. */
async function newTeacher(name) {
  const { body } = await admin.post(`${school}/teachers`).send({ name }).expect(201);
  const agent = app.client();
  await agent.post('/api/auth/login').send({ email: body.email.split('@')[0], password: body.password }).expect(200);
  assert.equal((await agent.get('/api/classes').expect(403)).body.code, 'change_password');
  await agent.post('/api/auth/password').send({ current: body.password, password: 'my-own-password' }).expect(200);
  return { ...body, agent };
}

test('a teacher without an email gets a login ID, and leaves cleanly', async () => {
  const one = await newTeacher('Asha Patel');
  assert.match(one.email, /^asha\..+@easystudy\.local$/);
  await admin.post(`${school}/teachers`).send({ name: 'Asha Patel' }).expect(409);
  const two = (await admin.post(`${school}/teachers`).send({ name: 'Asha Varli' }).expect(201)).body;
  assert.match(two.email, /^asha2\./);
  assert.match((await admin.post(`${school}/teachers`).send({ name: 'आशा' }).expect(201)).body.email, /^teacher\./);
  await admin.put(`/api/admin/classes/${room.id}/subjects`).send({ subjects: [{ name: 'Maths', teacherId: one.id }] }).expect(200);
  await one.agent.get(url()).expect(200);
  await teacher.delete(`/api/admin/teachers/${one.id}`).expect(403);
  await admin.delete(`/api/admin/teachers/${one.id}`).expect(200);
  await one.agent.get(url()).expect(401);
  const [subject] = (await ClassRoom.findById(room.id)).subjects;
  assert.deepEqual([subject.name, subject.teacher], ['Maths', undefined]);
  await admin.delete(`/api/admin/teachers/${room.teacher}`).expect(400); // still a class teacher
});

test('a subject teacher works on their own homework only', async () => {
  const maths = await newTeacher('Mahesh');
  const far = await User.findOne({ email: 'teacher2@demo.test' });
  const subjects = `/api/admin/classes/${room.id}/subjects`;
  await maths.agent.get(url()).expect(404);
  await admin.put(subjects).send({ subjects: [{ name: 'Maths', teacherId: far.id }] }).expect(400);
  await admin.put(subjects).send({ subjects: [{ name: 'Maths' }, { name: 'maths' }] }).expect(400);
  await admin.put(subjects).send({ subjects: [{ name: 'Maths', teacherId: maths.id }, { name: 'Hindi' }] }).expect(200);
  const info = (await maths.agent.get(url()).expect(200)).body;
  assert.deepEqual([info.manages, info.subjects, info.alerts], [false, ['Maths'], []]);
  for (const path of ['/students']) assert.equal((await maths.agent.get(url(path)).expect(403)).body.code, 'class_teacher_only');
  await maths.agent.post(url('/invites')).expect(403);
  await maths.agent.post(url('/panels')).send({ code: '123456' }).expect(403);
  await maths.agent.put(url('/settings')).send({}).expect(403);
  await maths.agent.delete(`/api/students/${kids[0].id}`).expect(403);

  const mine = (await maths.agent.post(url('/homework')).field({ subject: 'Maths', title: 'Sums', dueOn: '2026-12-26' }).expect(201)).body;
  const theirs = await Homework.findOne({ classroom: room._id, dueOn: DUE });
  await maths.agent.get(`/api/homework/${theirs.id}`).expect(200);
  await maths.agent.put(`/api/homework/${theirs.id}/marks/${kids[0].id}`).send({ mark: 'verified' }).expect(403);
  await maths.agent.put(url(`/check/${kids[0].id}`)).send({ day: DUE, mark: 'verified' }).expect(404);
  await other.put(`/api/homework/${mine.id}`).send({ subject: 'X', title: 'X', dueOn: '2026-12-26' }).expect(404);

  // Mistakes can be corrected until the first sign.
  const change = { subject: 'Maths', title: 'Sums 1 to 5', dueOn: '2026-12-28' };
  await maths.agent.put(`/api/homework/${mine.id}`).send({ ...change, dueOn: '2026-12-20' }).expect(400);
  await maths.agent.put(`/api/homework/${mine.id}`).send(change).expect(200);
  assert.equal((await Homework.findById(mine.id)).title, 'Sums 1 to 5');
  await maths.agent.put(`/api/homework/${mine.id}/marks/${kids[0].id}`).send({ mark: 'verified' }).expect(200);
  await maths.agent.put(`/api/homework/${mine.id}`).send(change).expect(400);
});

test('the daily check marks a whole day with one tap and can be undone', async () => {
  const check = async () => (await teacher.get(url('/check')).expect(200)).body;
  const homework = await Homework.find({ classroom: room._id, dueOn: DUE });
  await SignOff.deleteMany({ student: kids[4]._id, homework: { $in: homework.map((h) => h._id) } });
  const row = async () => (await check()).students.find((s) => s.id === kids[4].id);
  assert.equal((await check()).day, DUE);
  assert.equal((await row()).status, 'unsigned');
  const mark = (value) => teacher.put(url(`/check/${kids[4].id}`)).send({ day: DUE, mark: value });
  for (const [value, status] of [['verified', 'done'], ['not_done', 'not_done'], ['excused', 'excused'], [null, 'unsigned'], ['diary', 'done'], [null, 'unsigned']]) {
    await mark(value).expect(200);
    assert.equal((await row()).status, status, String(value));
  }
  await mark('nonsense').expect(400);
  await other.put(url(`/check/${kids[4].id}`)).send({ day: DUE, mark: 'verified' }).expect(404);
  // Taking a mark away never takes away what a parent signed.
  await SignOff.create({ homework: homework[0]._id, student: kids[4]._id, answer: 'self', via: 'passkey', signedAt: new Date() });
  await mark('verified').expect(200);
  await mark(null).expect(200);
  assert.equal((await SignOff.findOne({ homework: homework[0]._id, student: kids[4]._id })).answer, 'self');
});

test('messages reach the right parents only', async () => {
  const [a, b] = kids;
  await teacher.post(url('/notices')).send({ text: 'Meeting on Saturday' }).expect(201);
  await teacher.post(url('/notices')).send({ text: 'About your child', studentId: a.id }).expect(201);
  await teacher.post(url('/notices')).send({ text: '' }).expect(400);
  const stranger = await Student.findOne({ classroom: { $ne: room._id } });
  await teacher.post(url('/notices')).send({ text: 'x', studentId: stranger.id }).expect(404);
  await other.get(url('/notices')).expect(404);
  const seen = async (student) => (await (await parentAgent(app, teacher, student)).get('/api/parent/home').expect(200)).body.children[0];
  assert.deepEqual((await seen(a)).notices.map((n) => n.text), ['About your child', 'Meeting on Saturday']);
  const second = await seen(b);
  assert.deepEqual(second.notices.map((n) => n.text), ['Meeting on Saturday']);
  assert.ok(second.past.length > 0 && second.past.length <= 6);
  const notice = await Notice.findOne({ text: 'Meeting on Saturday' });
  await other.delete(url(`/notices/${notice.id}`)).expect(404);
  await teacher.delete(url(`/notices/${notice.id}`)).expect(200);
});

test('a classroom screen connects with a code and reaches nothing but its panel', async () => {
  const screen = app.client();
  assert.equal((await screen.get('/api/panel/me').expect(200)).body.classId, null);
  await screen.get(url('/panel')).expect(401);
  const pair = (await screen.post('/api/panel/pair').expect(201)).body;
  assert.match(pair.code, /^\d{6}$/);
  const ask = (agent = screen) => agent.post('/api/panel/pair/check').send({ secret: pair.secret });
  assert.equal((await ask().expect(200)).body.ready, false);
  await other.post(url('/panels')).send({ code: pair.code }).expect(404);
  await teacher.post(url('/panels')).send({ code: '000000' === pair.code ? '111111' : '000000' }).expect(400);
  await teacher.post(url('/panels')).send({ code: `${pair.code.slice(0, 3)} ${pair.code.slice(3)}` }).expect(200);
  assert.equal((await ask().expect(200)).body.ready, true);
  await ask(app.client()).expect(404); // one code, one screen
  assert.equal(await Pairing.countDocuments(), 0);

  assert.equal((await screen.get('/api/panel/me')).body.classId, room.id);
  assert.equal((await screen.get(url('/panel')).expect(200)).body.day, DUE);
  await screen.post(url('/lucky')).send({ day: DUE }).expect(200);
  await screen.post(url('/chat')).send({ text: 'hi', day: DUE }).expect(503);
  const otherRoom = await ClassRoom.findOne({ _id: { $ne: room._id } });
  await screen.get(`/api/classes/${otherRoom.id}/panel`).expect(404);
  for (const path of ['', '/students', '/homework', '/check', '/notices']) await screen.get(url(path)).expect(401);
  await screen.post(url('/homework')).expect(401);
  await screen.get('/api/classes').expect(401);

  // A teacher of another class who signs in on this screen still does not reach this class's children.
  await screen.post('/api/auth/login').send({ email: 'teacher2@demo.test', password: 'easystudy123' }).expect(200);
  await screen.get(url('/students')).expect(404);
  await screen.get(url('/panel')).expect(200);
  await screen.post('/api/auth/logout').send({ kind: 'staff' }).expect(200);

  await teacher.delete(url('/panels')).expect(200);
  await screen.get(url('/panel')).expect(401);
});

test('slips are made for children without a registered parent', async () => {
  const all = (await teacher.post(url('/invites')).expect(200)).body.slips;
  const registered = await Parent.distinct('students', { 'passkeys.0': { $exists: true } });
  assert.equal(all.length, kids.length - registered.length);
  assert.ok(all.every((s) => s.svg.startsWith('<svg')));
});

test('holidays move the next due day, and class numbers show who is active', async () => {
  await teacher.put(`${school}/holidays`).send({ holidays: [] }).expect(403);
  await admin.put(`${school}/holidays`).send({ holidays: [{ day: '2026-13-01', name: 'X' }] }).expect(400);
  await admin.put(`${school}/holidays`).send({ holidays: [{ day: '2026-12-25', name: 'Christmas' }, { day: '2026-12-26', name: 'Break' }] }).expect(200);
  assert.equal((await teacher.get(url()).expect(200)).body.nextDue, '2026-12-28'); // the 27th is a Sunday
  const info = (await admin.get(school).expect(200)).body;
  const own = info.classes.find((c) => c.id === room.id);
  assert.deepEqual([own.students, own.ready], [20, true]);
  assert.ok(own.week > 0);
  assert.ok((await admin.get('/api/admin/schools')).body.some((s) => s.week > 0 && s.students === 20));
});

test('a class with children cannot be deleted, an empty one can', async () => {
  await admin.delete(`/api/admin/classes/${room.id}`).expect(400);
  const { body } = await admin.post(`${school}/classes`).send({ grade: '9', section: 'z', teacherId: String(room.teacher) }).expect(201);
  await admin.put(`/api/admin/classes/${body.id}`).send({ grade: '5', section: 'a' }).expect(409);
  await admin.put(`/api/admin/classes/${body.id}`).send({ grade: '10', section: 'z' }).expect(200);
  await teacher.delete(`/api/admin/classes/${body.id}`).expect(403);
  await admin.delete(`/api/admin/classes/${body.id}`).expect(200);
  const added = (await admin.post('/api/admin/schools').send({ name: 'New Village School' }).expect(201)).body;
  assert.equal((await School.findById(added.id)).source, 'manual');
});
