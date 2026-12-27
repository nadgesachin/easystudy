import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { parentAgent, Phone, setTime, startApp } from './helpers.js';
import { Change, ClassRoom, Homework, SignOff, Student, SupportCase, User } from '../src/models.js';
import { questionNumbers } from '../src/doubts.js';
import { weekLimit } from '../src/load.js';

const MORNING = '2026-12-24T09:00:00+05:30';
const EVENING = '2026-12-24T18:00:00+05:30';
const DUE = '2026-12-24';
let app; let teacher; let other; let admin; let room; let kids; let school;
before(async () => {
  setTime(MORNING);
  app = await startApp();
  [teacher, other, admin] = await Promise.all(['teacher', 'teacher2', 'admin'].map((n) => app.signIn(`${n}@demo.test`)));
  room = await ClassRoom.findOne({ grade: '5' });
  kids = await Student.find({ classroom: room._id }).sort('rollNo');
  school = `/api/admin/schools/${room.school}`;
});
after(() => app.stop());
const url = (path = '') => `/api/classes/${room.id}${path}`;
const child = (k) => url(`/children/${k.id}`);

/** Registers this child's parent and returns their session with a way to sign the open homework. */
async function signer(kid) {
  const list = (await teacher.get(url('/students')).expect(200)).body;
  const parent = list.find((s) => s.id === kid.id).parents[0];
  const token = (await teacher.post(`/api/parents/${parent.id}/invite`).expect(200)).body.url.split('/').pop();
  const agent = app.client();
  const phone = new Phone();
  const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true }).expect(200);
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response: phone.register(body.options) }).expect(200);
  const home = async () => (await agent.get('/api/parent/home').expect(200)).body.children[0];
  const sign = async (answer) => {
    const [day] = (await home()).days;
    const answers = day.items.map((i, n) => ({ homeworkId: i.id, answer: 'self', ...(n === 0 && answer) }));
    const start = (await agent.post('/api/parent/signoff/options').send({ studentId: kid.id, dueOn: day.dueOn, answers }).expect(200)).body;
    await agent.post('/api/parent/signoff/verify').send({ challengeId: start.challengeId, response: phone.scan(start.options) }).expect(200);
    return day.items[0].id;
  };
  return { agent, home, sign };
}

test('a doubt travels from the parent to the teacher, to the panel without a name, and back', async () => {
  setTime(EVENING);
  const parent = await signer(kids[1]);
  const homeworkId = await parent.sign({ answer: 'not_done', reason: 'not_understood', stuck: 'Ananya: question 4' });
  assert.equal((await parent.home()).days[0].items[0].stuck, 'Ananya: question 4');
  const find = async (agent) => (await agent.get(url('/doubts')).expect(200)).body.find((d) => d.id === homeworkId);
  const doubt = await find(teacher);
  assert.deepEqual([doubt.count, doubt.questions, doubt.explained, doubt.children[0].name], [1, [4], false, kids[1].name]);

  setTime('2026-12-25T09:00:00+05:30');
  const shown = (await teacher.get(url('/panel')).expect(200)).body;
  assert.deepEqual(shown.doubts.map((d) => [d.id, d.count, d.questions]), [[homeworkId, 1, [4]]]);
  assert.ok(!JSON.stringify(shown.doubts).includes('Ananya'));

  await other.post(`/api/homework/${homeworkId}/explained`).expect(404);
  await parent.agent.post(`/api/homework/${homeworkId}/explained`).expect(401);
  assert.equal((await teacher.post(`/api/homework/${homeworkId}/explained`).expect(200)).body.children, 1);
  assert.equal((await find(teacher)).explained, true);
  assert.deepEqual((await teacher.get(url('/panel')).expect(200)).body.doubts, []);
  assert.deepEqual((await parent.home()).explained.map((e) => e.id), [homeworkId]);
});

test('signing again as done ends the doubt', async () => {
  setTime('2026-12-24T18:30:00+05:30');
  const parent = await signer(kids[2]);
  const homeworkId = await parent.sign({ answer: 'not_done', reason: 'not_understood', stuck: 'Q2' });
  await parent.sign({ answer: 'self' });
  const so = await SignOff.findOne({ homework: homeworkId, student: kids[2]._id }).lean();
  assert.deepEqual([so.answer, so.reason, so.stuck], ['self', undefined, undefined]);
  // Words for another reason are not kept.
  await parent.sign({ answer: 'not_done', reason: 'ill', stuck: 'private words' });
  assert.equal((await SignOff.findOne({ homework: homeworkId, student: kids[2]._id }).lean()).stuck, undefined);
});

test('question numbers are read from what parents write', () => {
  assert.deepEqual(questionNumbers(['Q3 and 4b', 'सवाल ४', 'page', undefined, '4']), [4, 3]);
});

test('an absent child is never counted as not done', async () => {
  setTime(MORNING);
  const kid = kids[5];
  await teacher.put(url(`/check/${kid.id}`)).send({ day: DUE, mark: 'absent' }).expect(200);
  const row = (await teacher.get(url('/check')).expect(200)).body.students.find((s) => s.id === kid.id);
  assert.deepEqual([row.status, row.items[0].mark], ['excused', 'absent']);
  const { progress } = (await teacher.get(child(kid)).expect(200)).body;
  assert.equal(progress.days.at(-1).status, 'absent');
});

test('"all fine" confirms what parents said and leaves the rest alone', async () => {
  setTime(MORNING);
  const homework = await Homework.find({ classroom: room._id, dueOn: DUE });
  const [first] = homework;
  const ids = homework.map((h) => h._id);
  await SignOff.deleteMany({ homework: { $in: ids }, student: kids[7]._id });
  await SignOff.updateOne({ homework: first._id, student: kids[8]._id }, { $set: { answer: 'self', teacherMark: 'not_done' } }, { upsert: true });
  assert.ok((await teacher.put(url('/check')).send({ day: DUE }).expect(200)).body.marked > 0);
  assert.equal(await SignOff.countDocuments({ homework: { $in: ids }, student: kids[7]._id }), 0);
  assert.equal((await SignOff.findOne({ homework: first._id, student: kids[8]._id })).teacherMark, 'not_done');
  assert.equal(await SignOff.countDocuments({ homework: { $in: ids }, answer: 'not_done', teacherMark: 'verified' }), 0);
  assert.equal((await teacher.put(url('/check')).send({ day: DUE }).expect(200)).body.marked, 0);
  await other.put(url('/check')).send({ day: DUE }).expect(404);
});

test('teacher and parent see the same progress, and no other parent does', async () => {
  setTime(MORNING);
  const parent = await parentAgent(app, teacher, kids[9]);
  const mine = (await parent.get(`/api/parent/children/${kids[9].id}/progress`).expect(200)).body;
  assert.deepEqual(mine, (await teacher.get(child(kids[9])).expect(200)).body.progress);
  assert.ok(mine.stars <= mine.days.length && mine.streak <= mine.stars);
  await parent.get(`/api/parent/children/${kids[10].id}/progress`).expect(404);
  await other.get(child(kids[9])).expect(404);
});

test('a missing sign does not break the streak, not done does', async () => {
  setTime(MORNING);
  const kid = kids[11];
  const homework = await Homework.find({ classroom: room._id, dueOn: { $lte: DUE } }).sort('dueOn');
  const days = [...new Set(homework.map((h) => h.dueOn))].slice(-4);
  await SignOff.deleteMany({ student: kid._id });
  const answer = { [days[0]]: 'not_done', [days[1]]: 'self', [days[3]]: 'helped' };
  await SignOff.insertMany(homework.filter((h) => answer[h.dueOn]).map((h) => ({ homework: h._id, student: kid._id, answer: answer[h.dueOn], via: 'dummy' })));
  assert.equal((await teacher.get(child(kid)).expect(200)).body.progress.streak, 2);
});

test('a support plan: suggested, steps, closed, and the school sees only numbers', async () => {
  setTime(MORNING);
  const before = (await teacher.get(url('/support')).expect(200)).body;
  assert.ok(before.suggested.length, 'the demo has children who need help');
  const kid = before.suggested[0].student;
  const path = url(`/children/${kid.id}/support`);
  await teacher.post(path).send({ kind: 'shouted' }).expect(400);
  await teacher.post(path).send({ kind: 'talked', note: 'Secret family note' }).expect(201);
  assert.equal((await teacher.post(path).send({ kind: 'called' }).expect(201)).body.steps.length, 2);
  await other.post(path).send({ kind: 'talked' }).expect(404);
  const during = (await teacher.get(url('/support')).expect(200)).body;
  assert.ok(during.open.some((c) => c.student.id === kid.id) && !during.suggested.some((s) => s.student.id === kid.id));

  setTime('2027-01-02T09:00:00+05:30');
  const today = (await admin.get(`${school}/today`).expect(200)).body;
  assert.deepEqual(today.classes[0].support, { open: 1, stale: 1 });
  const text = JSON.stringify(today) + JSON.stringify((await admin.get(`${school}/report?month=2026-12`).expect(200)).body);
  assert.ok(!text.includes('Secret') && !text.includes(kid.name));
  await teacher.get(`${school}/today`).expect(403);

  await teacher.put(path).send({ outcome: 'nonsense' }).expect(400);
  await teacher.put(path).send({ outcome: 'better' }).expect(200);
  await teacher.put(path).send({ outcome: 'better' }).expect(404);
  await teacher.post(path).send({ kind: 'met' }).expect(201); // a new plan can start later
  assert.equal(await SupportCase.countDocuments({ student: kid.id }), 2);
});

test('the month report adds up and refuses a wrong month', async () => {
  setTime(MORNING);
  const { body } = await admin.get(`${school}/report?month=2026-12`).expect(200);
  assert.deepEqual([body.from, body.to], ['2026-12-01', '2026-12-31']);
  const [row] = body.classes;
  assert.ok(row.homework > 0 && row.done > 0 && row.done <= 100 && row.signed <= 100);
  await admin.get(`${school}/report?month=2026-13`).expect(400);
});

test('homework minutes, the question for parents, and the policy limit', async () => {
  setTime(EVENING);
  const send = (extra) => teacher.post(url('/homework')).field({ subject: 'EVS', title: 'Leaves', dueOn: '2026-12-26', ...extra });
  await send({ minutes: '500' }).expect(400);
  const { id } = (await send({ minutes: '20', ask: 'Which leaf did you find?' }).expect(201)).body;
  const saved = (await teacher.get(`/api/homework/${id}`).expect(200)).body;
  assert.deepEqual([saved.minutes, saved.ask], [20, 'Which leaf did you find?']);
  const { load } = (await teacher.get(url()).expect(200)).body;
  assert.equal(load.limit, 120);
  assert.ok(load.minutes >= 20);
  assert.deepEqual(['2', 'IV', 'Class 7', '10', 'Nursery'].map(weekLimit), [0, 120, 360, 720, null]);
});

test('the list of changes names who did what, only for that school', async () => {
  await admin.post(`${school}/teachers`).send({ name: 'Nita Shah' }).expect(201);
  const rows = (await admin.get(`${school}/changes`).expect(200)).body;
  assert.deepEqual([rows[0].by, rows[0].what], ['Demo Admin', 'Added teacher Nita Shah']);
  assert.ok(!JSON.stringify(rows).toLowerCase().includes('password:'));
  const far = await User.findOne({ email: 'teacher2@demo.test' });
  assert.deepEqual((await admin.get(`/api/admin/schools/${far.school}/changes`).expect(200)).body, []);
  await teacher.get(`${school}/changes`).expect(403);
  assert.equal(await Change.countDocuments({ what: /Secret/ }), 0);
});
