import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { setTime, startApp } from './helpers.js';
import { ClassRoom, LuckyCheck, Parent, SignOff, Student, User } from '../src/models.js';

let app; let teacher; let other; let admin; let room;
before(async () => {
  setTime('2026-12-23T18:00:00+05:30');
  app = await startApp();
  [teacher, other, admin] = await Promise.all(['teacher', 'teacher2', 'admin'].map((n) => app.signIn(`${n}@demo.test`)));
  room = await ClassRoom.findOne({ grade: '5' });
});
after(() => app.stop());

const list = [
  { rollNo: 31, name: 'New One', parents: [{ relation: 'mother', name: 'Mother One' }, { relation: 'father', name: 'Father One' }] },
  { rollNo: 32, name: 'नया दो', parents: [] },
];

test('a class list is added once, and nothing is saved if it does not fit', async () => {
  const url = `/api/classes/${room.id}/students/import`;
  await other.post(url).send({ students: list }).expect(404);
  assert.deepEqual((await teacher.post(url).send({ students: list }).expect(201)).body, { students: 2, parents: 2 });
  assert.deepEqual((await teacher.post(url).send({ students: list }).expect(201)).body, { students: 0, parents: 0 });
  const more = [{ ...list[1], parents: [{ relation: 'guardian', name: 'Dadi' }] }];
  assert.deepEqual((await teacher.post(url).send({ students: more }).expect(201)).body, { students: 0, parents: 1 });

  const count = await Student.countDocuments();
  const wrong = [{ rollNo: 33, name: 'Fine' }, { rollNo: 1, name: 'Somebody Else' }];
  const { body } = await teacher.post(url).send({ students: wrong }).expect(409);
  assert.match(body.message, /: 1$/);
  for (const students of [[], 'x', [{ rollNo: 40 }], [{ rollNo: '40', name: 'A' }], [{ rollNo: 0, name: 'A' }], [{ rollNo: 40, name: { $gt: '' } }],
    [{ rollNo: 40, name: 'A' }, { rollNo: 40, name: 'B' }], [{ rollNo: 40, name: 'A', parents: [{ relation: 'uncle', name: 'B' }] }]]) {
    await teacher.post(url).send({ students }).expect(400);
  }
  assert.equal(await Student.countDocuments(), count);
});

test('a student can be corrected, and removing one removes their records only', async () => {
  const [gone, stays] = await Student.find({ classroom: room._id, rollNo: { $in: [2, 3] } }).sort('rollNo');
  await other.put(`/api/students/${gone.id}`).send({ name: 'X', rollNo: 2 }).expect(404);
  await other.delete(`/api/students/${gone.id}`).expect(404);
  await teacher.put(`/api/students/${gone.id}`).send({ name: 'Right Name', rollNo: 3 }).expect(409);
  await teacher.put(`/api/students/${gone.id}`).send({ name: 'Right Name', rollNo: 50 }).expect(200);
  assert.equal((await Student.findById(gone.id)).name, 'Right Name');

  const own = await Parent.findOne({ students: gone._id });
  const shared = await Parent.create({ name: 'Shared', relation: 'mother', students: [gone._id, stays._id] });
  await LuckyCheck.create({ classroom: room._id, day: '2026-12-22', picks: [{ student: gone._id }, { student: stays._id }] });
  const before = await SignOff.countDocuments({ student: stays._id });
  await teacher.delete(`/api/students/${gone.id}`).expect(200);
  assert.equal(await Student.findById(gone.id), null);
  assert.equal(await SignOff.countDocuments({ student: gone._id }), 0);
  assert.equal(await SignOff.countDocuments({ student: stays._id }), before);
  assert.equal(await Parent.findById(own.id), null);
  assert.equal((await Parent.findById(shared.id)).students.length, 1);
  assert.equal((await LuckyCheck.findOne({ day: '2026-12-22' })).picks.length, 1);
  await teacher.get(`/api/classes/${room.id}/panel`).expect(200);

  await teacher.delete(`/api/students/${stays.id}/parents/${shared.id}`).expect(200);
  assert.equal(await Parent.findById(shared.id), null);
  await teacher.delete(`/api/students/${stays.id}/parents/${shared.id}`).expect(404);
});

test('a new password works and signs out other devices', async () => {
  const phone = await app.signIn('teacher2@demo.test');
  await phone.post('/api/auth/password').send({ current: 'wrong', password: 'another-one' }).expect(400);
  await phone.post('/api/auth/password').send({ current: 'easystudy123', password: 'short' }).expect(400);
  await phone.post('/api/auth/password').send({ current: 'easystudy123', password: 'another-one' }).expect(200);
  await phone.get('/api/classes').expect(200);
  await other.get('/api/classes').expect(401);

  const user = await User.findOne({ email: 'teacher2@demo.test' });
  await teacher.put(`/api/admin/teachers/${user.id}/password`).send({ password: 'from-the-admin' }).expect(403);
  await admin.put(`/api/admin/teachers/${user.id}/password`).send({ password: 'from-the-admin' }).expect(200);
  await phone.get('/api/classes').expect(401);
  await app.client().post('/api/auth/login').send({ email: user.email, password: 'from-the-admin' }).expect(200);
  const me = await User.findOne({ role: 'admin' });
  await admin.put(`/api/admin/teachers/${me.id}/password`).send({ password: 'from-the-admin' }).expect(404);
});

test('a class can move to another teacher of the same school', async () => {
  const school = `/api/admin/schools/${room.school}`;
  const { body } = await admin.post(`${school}/teachers`).send({ name: 'Third', email: 'third@demo.test', password: 'longenough' }).expect(201);
  const outsider = await User.findOne({ email: 'teacher2@demo.test' });
  const url = `/api/admin/classes/${room.id}/teacher`;
  await teacher.put(url).send({ teacherId: body.id }).expect(403);
  await admin.put(url).send({ teacherId: outsider.id }).expect(400);
  await admin.put(url).send({ teacherId: body.id }).expect(200);
  await teacher.get(`/api/classes/${room.id}`).expect(404);
});
