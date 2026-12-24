import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';
import { ClassRoom, School, User } from '../src/models.js';
import { syncSchools } from '../src/schools/source.js';

let app; let boss; let teacher; let room; let schools;
const own = 'my-own-password';
before(async () => {
  app = await startApp();
  await syncSchools({ builtIn: true });
  [boss, teacher] = await Promise.all(['admin', 'teacher'].map((n) => app.signIn(`${n}@demo.test`)));
  room = await ClassRoom.findOne({ grade: '5' });
  const others = await School.find({ _id: { $ne: room.school } }).limit(3);
  schools = [String(room.school), ...others.map((s) => s.id)];
});
after(() => app.stop());

const make = (schoolIds, renew) => boss.post('/api/admin/school-logins').send({ schoolIds, renew });
const signIn = async (login, status = 200) => {
  const agent = app.client();
  await agent.post('/api/auth/login').send({ email: login.email, password: login.password }).expect(status);
  return agent;
};

test('logins are made once, and only the main admin makes them', async () => {
  await teacher.post('/api/admin/school-logins').send({ schoolIds: schools }).expect(403);
  for (const wrong of [undefined, [], 'x', ['x'], Array(9).fill(schools[0])]) await make(wrong).expect(400);
  await make(schools, 'all').expect(400);

  const { body } = await make(schools).expect(201);
  assert.equal(body.length, 4);
  assert.equal(new Set(body.map((l) => l.password)).size, 4);
  assert.equal(new Set(body.map((l) => l.email)).size, 4);
  assert.deepEqual((await make(schools).expect(201)).body, []);
  const saved = await User.findOne({ email: body[0].email });
  assert.ok(!JSON.stringify(saved).includes(body[0].password));
  const list = (await boss.get('/api/admin/schools').expect(200)).body;
  assert.equal(list.filter((s) => s.login === 'unused').length, 4);
  assert.ok(!JSON.stringify(list).includes('passwordHash'));

});

test('an own password comes first, then only the own school is open', async () => {
  const [login] = (await make([schools[0]], 'unused').expect(201)).body;
  const head = await signIn(login);
  assert.equal((await head.get('/api/auth/me')).body.staff.mustChangePassword, true);
  for (const url of [`/api/admin/schools/${schools[0]}`, '/api/classes', `/api/classes/${room.id}/students`]) {
    assert.equal((await head.get(url).expect(403)).body.code, 'change_password');
  }
  await head.post('/api/auth/password').send({ current: login.password, password: login.password }).expect(400);
  await head.post('/api/auth/password').send({ current: login.password, password: own }).expect(200);
  await signIn(login, 401);

  // Own school: teachers and classes.
  const mine = (await head.get(`/api/admin/schools/${schools[0]}`).expect(200)).body;
  assert.equal(mine.login, undefined);
  const t = (await head.post(`/api/admin/schools/${schools[0]}/teachers`).send({ name: 'New', email: 'new@demo.test', password: 'password1' }).expect(201)).body;
  await head.post(`/api/admin/schools/${schools[0]}/classes`).send({ grade: '8', section: 'a', teacherId: t.id }).expect(201);
  await head.put(`/api/admin/teachers/${t.id}/password`).send({ password: 'password2' }).expect(200);
  await head.get(`/api/classes/${room.id}/students`).expect(200);

  // Everything else is closed.
  await head.get('/api/admin/schools').expect(403);
  await head.post('/api/admin/schools/sync').expect(403);
  await head.post('/api/admin/school-logins').send({ schoolIds: [schools[1]], renew: 'any' }).expect(403);
  await head.get(`/api/admin/schools/${schools[1]}`).expect(404);
  await head.post(`/api/admin/schools/${schools[1]}/teachers`).send({ name: 'X', email: 'x@demo.test', password: 'password1' }).expect(404);
  const far = await User.create({ name: 'Far', email: 'far@demo.test', role: 'teacher', school: schools[1], passwordHash: 'x'.repeat(60) });
  const farRoom = await ClassRoom.create({ school: schools[1], grade: '3', section: 'A', teacher: far._id });
  await head.put(`/api/admin/teachers/${far.id}/password`).send({ password: 'password1' }).expect(404);
  await head.put(`/api/admin/classes/${farRoom.id}/teacher`).send({ teacherId: t.id }).expect(404);
  await head.put(`/api/admin/classes/${room.id}/teacher`).send({ teacherId: far.id }).expect(400);
  await head.get(`/api/classes/${farRoom.id}/students`).expect(404);
  await head.post(`/api/classes/${farRoom.id}/chat`).send({ text: 'hi' }).expect(404);
  assert.ok((await head.get('/api/classes').expect(200)).body.every((c) => c.id !== farRoom.id));
  // Another admin's password is out of reach too.
  const admin = await User.findOne({ role: 'admin' });
  await head.put(`/api/admin/teachers/${admin.id}/password`).send({ password: 'password1' }).expect(404);

  // A changed password survives "unused", and "any" replaces it and signs the person out.
  assert.deepEqual((await make([schools[0]], 'unused').expect(201)).body, []);
  assert.equal((await make([schools[0]], 'any').expect(201)).body.length, 1);
  await head.get('/api/classes').expect(401);
});
