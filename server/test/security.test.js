import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { parentAgent, setTime, startApp } from './helpers.js';
import { Access, Change, ClassRoom, Homework, HomeworkFile, LuckyCheck, Notice, Parent, School, SignOff, Student, SupportCase, User } from '../src/models.js';
import { hideContacts } from '../src/names.js';

let app; let admin; let teacher; let other; let roomA; let roomB; let kidA; let kidB;
before(async () => {
  setTime('2026-12-23T18:00:00+05:30');
  app = await startApp();
  [admin, teacher, other] = await Promise.all(['admin@demo.test', 'teacher@demo.test', 'teacher2@demo.test'].map((e) => app.signIn(e)));
  roomA = await ClassRoom.findOne({ teacher: await User.findOne({ email: 'teacher@demo.test' }) });
  roomB = await ClassRoom.findOne({ teacher: await User.findOne({ email: 'teacher2@demo.test' }) });
  kidA = await Student.findOne({ classroom: roomA._id }).sort('rollNo');
  kidB = await Student.create({ classroom: roomB._id, name: 'Zoya Test', rollNo: 90 });
});
after(() => app.stop());

test('a teacher cannot reach a child of another class through the parent', async () => {
  const agent = await parentAgent(app, teacher, kidA);
  const { id } = (await teacher.get(`/api/classes/${roomA.id}/students`)).body.find((s) => s.id === kidA.id).parents[0];
  await Parent.updateOne({ _id: id }, { $push: { students: kidB._id } });
  assert.equal((await agent.get('/api/parent/home').expect(200)).body.children.length, 2);

  await teacher.delete(`/api/parents/${id}/passkeys`).expect(200);
  assert.equal(await Change.countDocuments({ what: /Removed the phone/ }), 2, 'both schools see it');
  const { url, split } = (await teacher.post(`/api/parents/${id}/invite`).expect(200)).body;
  assert.equal(split, true);
  const seen = (await app.client().get(`/api/invite/${url.split('/').pop()}`).expect(200)).body;
  assert.deepEqual(seen.children.map((c) => c.name), [kidA.name]);
  // The other child keeps the parent, and only their own teacher makes the code for it.
  const rest = await Parent.find({ students: kidB._id });
  assert.equal(rest.length, 1);
  await teacher.post(`/api/parents/${rest[0].id}/invite`).expect(404);
  assert.equal((await other.post(`/api/parents/${rest[0].id}/invite`).expect(200)).body.split, false);

  // The same through the printed slips.
  await Parent.updateOne({ _id: id }, { $push: { students: kidB._id } });
  await teacher.post(`/api/classes/${roomA.id}/invites`).expect(200);
  assert.deepEqual((await Parent.findById(id)).students.map(String), [kidA.id]);
});

test('a second child is added only with permission', async () => {
  const parent = await Parent.create({ name: 'Second', relation: 'mother', students: [kidB._id] });
  const token = (await other.post(`/api/parents/${parent.id}/invite`).expect(200)).body.url.split('/').pop();
  const agent = await parentAgent(app, teacher, await Student.findOne({ classroom: roomA._id, rollNo: 3 }));
  assert.equal((await agent.post(`/api/invite/${token}/claim`).expect(400)).body.code, 'consent');
  await agent.post(`/api/invite/${token}/claim`).send({ consent: true }).expect(200);
});

test('messages about one child stay with the class teacher, follow the child and go with the child', async () => {
  const subject = await User.create({ name: 'Subject Sir', email: 'subject@demo.test', role: 'teacher', school: roomA.school, passwordHash: (await User.findOne({ email: 'teacher@demo.test' })).passwordHash });
  await ClassRoom.updateOne({ _id: roomA._id }, { $push: { subjects: { name: 'Art', teacher: subject._id } } });
  const agent = await app.signIn('subject@demo.test');
  const url = `/api/classes/${roomA.id}/notices`;
  await teacher.post(url).send({ text: 'Private', studentId: kidA.id }).expect(201);
  await teacher.post(url).send({ text: 'For all' }).expect(201);
  await agent.post(url).send({ text: 'Mine', studentId: kidA.id }).expect(201);
  const { notices } = (await agent.get(url).expect(200)).body;
  assert.deepEqual(Object.fromEntries(notices.map((n) => [n.text, n.canDelete])), { Mine: true, 'For all': false });
  await agent.delete(`${url}/${(await Notice.findOne({ text: 'For all' })).id}`).expect(404);
  await agent.delete(`${url}/${(await Notice.findOne({ text: 'Mine' })).id}`).expect(200);
  assert.equal((await teacher.get(url)).body.notices.length, 2);

  const next = await ClassRoom.create({ school: roomA.school, grade: '6', section: 'Z', teacher: subject._id });
  await admin.put(`/api/students/${kidA.id}/class`).send({ classId: next.id, rollNo: 1 }).expect(200);
  assert.ok(!(await teacher.get(url)).body.notices.some((n) => n.text === 'Private'));
  await admin.delete(`/api/students/${kidA.id}`).expect(200);
  assert.equal(await Notice.exists({ student: kidA._id }), null);

  // An empty class leaves no files behind.
  const file = await HomeworkFile.create({ classroom: next._id, name: 'a.png', mime: 'image/png', data: Buffer.alloc(10) });
  await Homework.create({ classroom: next._id, subject: 'Art', title: 'x', assignedOn: '2026-12-20', dueOn: '2026-12-21', file: file._id });
  await admin.delete(`/api/admin/classes/${next.id}`).expect(200);
  assert.equal(await HomeworkFile.exists({ classroom: next._id }), null);
});

test('the classroom screen changes the latest day only and cannot turn an old result around', async () => {
  const screen = app.client();
  const pair = (await screen.post('/api/panel/pair').expect(201)).body;
  await teacher.post(`/api/classes/${roomA.id}/panels`).send({ code: pair.code }).expect(200);
  await screen.post('/api/panel/pair/check').send({ secret: pair.secret }).expect(200);
  const url = `/api/classes/${roomA.id}/lucky`;
  const days = (await Homework.distinct('dueOn', { classroom: roomA._id, dueOn: { $lte: '2026-12-23' } })).sort();
  const [earlier, day] = days.slice(-2);
  assert.equal((await screen.post(url).send({ day: earlier }).expect(403)).body.code, 'past_day');
  const [pick] = (await screen.post(url).send({ day }).expect(200)).body;
  const put = (agent, result) => agent.put(`${url}/${pick.id}`).send({ day, result });
  await put(screen, 'failed').expect(200);
  await put(screen, 'passed').expect(200); // a wrong tap
  await put(screen, 'failed').expect(200);
  setTime('2026-12-23T18:20:00+05:30');
  assert.equal((await put(screen, 'passed').expect(403)).body.code, 'result_fixed');
  await put(teacher, 'passed').expect(200);
});

test('easy passwords are refused, and a handed-out one opens nothing else', async () => {
  const user = await User.findOne({ email: 'teacher2@demo.test' });
  const change = (password) => other.post('/api/auth/password').send({ current: 'easystudy123', password });
  for (const easy of ['password1', '12345678', '9876543210', 'aaaa1111', 'EasyStudy@123', 'Ramesh@2026', 'teacher2x']) assert.equal((await change(easy).expect(400)).body.code, 'easy_password', easy);
  await change('mango river seven').expect(200);

  await User.updateOne({ _id: user._id }, { $set: { mustChangePassword: true } });
  const screen = app.client();
  const pair = (await screen.post('/api/panel/pair')).body;
  await teacher.post(`/api/classes/${roomA.id}/panels`).send({ code: pair.code }).expect(200);
  await screen.post('/api/panel/pair/check').send({ secret: pair.secret }).expect(200);
  await screen.post('/api/auth/login').send({ email: 'teacher2@demo.test', password: 'mango river seven' }).expect(200);
  assert.equal((await screen.get(`/api/classes/${roomB.id}/panel`).expect(403)).body.code, 'change_password');
  await User.updateOne({ _id: user._id }, { $unset: { mustChangePassword: 1 } });
});

test('one login has one limit, with or without its ending', async () => {
  const agent = app.client();
  const wrong = (email) => agent.post('/api/auth/login').send({ email, password: 'wrong' });
  for (let i = 0; i < 5; i += 1) { await wrong('dnh-x').expect(401); await wrong('DNH-X@easystudy.local').expect(401); }
  await wrong('dnh-x').expect(429);
});

test('sign-ins and opened lists are written down for the school', async () => {
  await app.client().post('/api/auth/login').send({ email: 'teacher@demo.test', password: 'wrong' }).expect(401);
  await teacher.get(`/api/classes/${roomA.id}/students`).expect(200);
  await admin.get(`/api/classes/${roomA.id}/students`).expect(200);
  const { body } = await admin.get(`/api/admin/schools/${roomA.school}/access`).expect(200);
  const has = (what, role) => body.some((a) => a.what.startsWith(what) && a.role === role);
  assert.ok(has('Signed in', 'teacher') && has('Wrong password', 'teacher') && has('Opened the list', 'teacher') && has('Opened the list', 'admin'));
  await teacher.get(`/api/admin/schools/${roomA.school}/access`).expect(403);
  assert.ok((await admin.get('/api/system').expect(200)).body.access.every((a) => a.role === 'admin'));
  const names = await Student.distinct('name');
  assert.ok(!(await Access.distinct('what')).some((w) => names.some((n) => w.includes(n))));
});

test('records older than 400 days can go, newer ones stay', async () => {
  const make = async (dueOn) => {
    const file = await HomeworkFile.create({ classroom: roomB._id, name: 'a.png', mime: 'image/png', data: Buffer.alloc(10) });
    const h = await Homework.create({ classroom: roomB._id, subject: 'EVS', title: 'Old', assignedOn: dueOn, dueOn, file: file._id });
    await SignOff.create({ homework: h._id, student: kidB._id, answer: 'self', via: 'diary' });
    await LuckyCheck.create({ classroom: roomB._id, day: dueOn, picks: [] });
    return h;
  };
  const [old, recent] = [await make('2025-10-01'), await make('2025-12-15')];
  const plan = (closedAt) => SupportCase.create({ classroom: roomB._id, student: kidB._id, openedAt: closedAt, lastStepAt: closedAt, closedAt, outcome: 'better' });
  await plan(new Date('2025-10-01')); await plan(new Date('2026-10-01'));
  await teacher.delete('/api/system/old-records').expect(403);
  assert.equal((await admin.get('/api/system')).body.oldRecords.count, 1);
  assert.equal((await admin.delete('/api/system/old-records').expect(200)).body.removed, 1);
  assert.deepEqual([await SignOff.exists({ homework: old._id }), await HomeworkFile.exists({ _id: old.file }), await LuckyCheck.exists({ day: '2025-10-01' })], [null, null, null]);
  assert.ok(await SignOff.exists({ homework: recent._id }) && await HomeworkFile.exists({ _id: recent.file }));
  assert.equal(await SupportCase.countDocuments({ student: kidB._id }), 1);
});

test('the privacy page can name a contact, set by the main admin only', async () => {
  await teacher.put('/api/system/contact').send({ text: 'x' }).expect(403);
  await admin.put('/api/system/contact').send({ text: 'Head of the school' }).expect(200);
  const res = await app.client().get('/api/contact').expect(200);
  assert.equal(res.body.text, 'Head of the school');
  assert.match(res.headers['permissions-policy'], /camera=\(\)/);
});

test('phone numbers and addresses never go to the AI, homework numbers do', () => {
  assert.equal(hideContacts('call 98765 43210 or +91-9876543210 or a.b@c.in'), 'call … or … or …');
  assert.equal(hideContacts('९८७६५४३२१० पर'), '… पर');
  assert.equal(hideContacts('sums 12 13 14 15, page 142'), 'sums 12 13 14 15, page 142');
});

test('nothing a visitor without a sign-in can open holds a child', async () => {
  const [school] = await School.find();
  const file = await HomeworkFile.create({ classroom: roomA._id, name: 'a.png', mime: 'image/png', data: Buffer.alloc(10) });
  const a = `/api/classes/${roomA.id}`;
  const paths = [a, '/api/classes', ...['students', 'homework', 'check', 'notices', 'panel', 'doubts', 'support', `children/${kidB.id}`].map((p) => `${a}/${p}`), '/api/parent/home', `/api/parent/children/${kidB.id}/progress`,
    `/api/files/${file.id}`, '/api/system', '/api/admin/schools', ...['', '/today', '/report', '/changes', '/access'].map((p) => `/api/admin/schools/${school.id}${p}`)];
  for (const path of paths) await app.client().get(path).expect(401);
  // And a parent reaches no other child, no staff page and no file of another class.
  const agent = await parentAgent(app, teacher, await Student.findOne({ classroom: roomA._id, rollNo: 5 }));
  const theirs = await HomeworkFile.create({ classroom: roomB._id, name: 'a.png', mime: 'image/png', data: Buffer.alloc(10) });
  await agent.get(`/api/files/${file.id}`).expect(200);
  await agent.get(`/api/files/${theirs.id}`).expect(404);
  await agent.get(`/api/parent/children/${kidB.id}/progress`).expect(404);
  for (const path of paths.filter((p) => !/files|parent/.test(p))) await agent.get(path).expect(401);
});
