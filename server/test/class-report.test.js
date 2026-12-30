import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { setTime, startApp } from './helpers.js';
import { Access, ClassRoom, Homework, SignOff, Student, User } from '../src/models.js';

let app; let teacher; let room; let kids;
const get = (agent, month) => agent.get(`/api/classes/${room.id}/report${month ? `?month=${month}` : ''}`);

before(async () => {
  setTime('2026-12-23T18:00:00+05:30');
  app = await startApp();
  teacher = await app.signIn('teacher@demo.test');
  const { _id, school } = await User.findOne({ email: 'teacher@demo.test' });
  room = await ClassRoom.create({ school, grade: '7', section: 'R', teacher: _id });
  kids = await Student.create(['Done', 'Missed', 'Silent', 'Ill', 'Absent', 'Late'].map((name, i) => ({ classroom: room._id, name, rollNo: i + 1, ...(name === 'Late' && { joinedOn: '2026-12-02' }) })), { ordered: true });
  const make = (subject, dueOn) => Homework.create({ classroom: room._id, subject, title: 'x', assignedOn: '2026-11-29', dueOn });
  const [maths, hindi, next, open, before] = [await make('Maths', '2026-12-01'), await make('Hindi', '2026-12-01'), await make('Maths', '2026-12-03'), await make('Maths', '2026-12-24'), await make('Maths', '2026-11-30')];
  const [done, missed, , ill, absent] = kids;
  const sign = (homework, student, more) => ({ homework: homework._id, student: student._id, ...more });
  await SignOff.insertMany([
    ...[maths, hindi, next, open, before].map((h) => sign(h, done, { answer: 'self' })),
    sign(maths, missed, { answer: 'helped' }), sign(hindi, missed, { answer: 'not_done', reason: 'not_understood' }),
    sign(maths, ill, { answer: 'not_done', reason: 'ill' }), sign(hindi, ill, { answer: 'not_done', reason: 'ill' }),
    sign(maths, absent, { teacherMark: 'absent' }), sign(hindi, absent, { teacherMark: 'absent' }),
    sign(next, absent, { teacherMark: 'excused' }),
  ]);
});
after(() => app.stop());

test('the register shows each child’s days, without open days and days before the child came', async () => {
  const { body } = await get(teacher, '2026-12').expect(200);
  assert.deepEqual([body.className, body.days, body.homework], ['7-R', ['2026-12-01', '2026-12-03'], 3]);
  const row = Object.fromEntries(body.students.map((s) => [s.name, s]));
  assert.deepEqual(body.students.map((s) => [s.name, ...s.days]), [
    ['Done', 'done', 'done'], ['Missed', 'not_done', 'unsigned'], ['Silent', 'unsigned', 'unsigned'],
    ['Ill', 'ill', 'unsigned'], ['Absent', 'absent', 'excused'], ['Late', null, 'unsigned'],
  ]);
  assert.deepEqual([row.Missed.done, row.Missed.notDone, row.Missed.unsigned, row.Missed.away, row.Missed.stuck], [0, 1, 1, 0, 1]);
  assert.equal(row.Absent.away, 2);
  assert.deepEqual(body.subjects, [{ subject: 'Hindi', stuck: 1, done: 50 }, { subject: 'Maths', stuck: 0, done: 100 }]);
});

test('without a month it is this month, and other months stand alone', async () => {
  const { body } = await get(teacher).expect(200);
  assert.deepEqual([body.month, body.today], ['2026-12', '2026-12-23']);
  assert.deepEqual((await get(teacher, '2026-11').expect(200)).body.days, ['2026-11-30']);
  assert.deepEqual((await get(teacher, '2026-10').expect(200)).body.subjects, []);
  for (const wrong of ['2026-13', 'x', '2026-12-01']) await get(teacher, wrong).expect(400);
  await teacher.get(`/api/classes/${room.id}/report?month=2026-12&month=2026-11`).expect(400);
});

test('only the class teacher and the admins open it, and it is written down', async () => {
  const { passwordHash, school } = await User.findOne({ email: 'teacher@demo.test' });
  const art = await User.create({ name: 'Art', email: 'art@demo.test', role: 'teacher', school, passwordHash });
  await ClassRoom.updateOne({ _id: room._id }, { $push: { subjects: { name: 'Art', teacher: art._id } } });
  assert.equal((await get(await app.signIn('art@demo.test')).expect(403)).body.code, 'class_teacher_only');
  await get(await app.signIn('teacher2@demo.test')).expect(404);
  await get(app.client()).expect(401);
  await get(await app.signIn('admin@demo.test')).expect(200);
  assert.ok(await Access.exists({ what: 'Opened the month report of class 7-R', role: 'teacher' }));
});
