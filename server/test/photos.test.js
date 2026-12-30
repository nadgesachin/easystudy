import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parentAgent, setTime, startApp } from './helpers.js';
import { config } from '../src/config.js';
import { bareJpeg } from '../src/jpeg.js';
import { Access, ClassRoom, Homework, PagePhoto, SignOff, Student, User } from '../src/models.js';

const DUE = '2026-12-24';
const plain = await readFile(new URL('../src/demo-page.jpg', import.meta.url));
/** The same picture as a phone would send it: with the place in it, and something hidden after the end. */
const details = Buffer.from('Exif\0\0GPS 20.27N 73.01E');
const head = Buffer.from([0xff, 0xe1, 0, details.length + 2]);
const fromPhone = Buffer.concat([plain.subarray(0, 2), head, details, plain.subarray(2), Buffer.from('GPS again')]);

let app; let teacher; let admin; let room; let kids; let homework; let parent;
before(async () => {
  setTime('2026-12-23T18:00:00+05:30');
  app = await startApp();
  [teacher, admin] = await Promise.all(['teacher@demo.test', 'admin@demo.test'].map((e) => app.signIn(e)));
  room = await ClassRoom.findOne({ teacher: await User.findOne({ email: 'teacher@demo.test' }) });
  kids = await Student.find({ classroom: room._id }).sort('rollNo');
  homework = await Homework.find({ classroom: room._id, dueOn: DUE }).sort('_id');
  parent = await parentAgent(app, teacher, kids[0]);
});
after(() => app.stop());

const path = (kid, h) => `/api/parent/children/${kid.id}/photos/${h.id}`;
const add = (agent, kid, h, bytes = fromPhone) => agent.put(path(kid, h)).attach('photo', bytes, { filename: 'page.jpg', contentType: 'image/jpeg' });
const has = (h, kid = kids[0]) => PagePhoto.exists({ homework: h._id, student: kid._id });

test('the place and the phone are taken out of a photo, and only a whole JPEG passes', () => {
  assert.ok(fromPhone.includes('GPS'));
  const bare = bareJpeg(fromPhone);
  assert.ok(!bare.includes('GPS'));
  assert.deepEqual(bare, bareJpeg(plain));
  for (const wrong of [Buffer.alloc(0), Buffer.from('<script>'), plain.subarray(0, 200), Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 0, 1, 1])]) assert.equal(bareJpeg(wrong), null);
});

test('a parent adds, changes and removes a page, and it leaves by itself after 7 days', async () => {
  const [first] = homework;
  const { id } = (await add(parent, kids[0], first).expect(201)).body;
  const child = (await parent.get('/api/parent/home').expect(200)).body.children[0];
  assert.equal(child.photos, true);
  assert.equal(child.days.find((d) => d.dueOn === DUE).items.find((i) => i.id === first.id).photo, id);
  const seen = await parent.get(`/api/photos/${id}`).expect(200).expect('Content-Type', 'image/jpeg').expect('Cache-Control', 'no-store');
  assert.ok(!seen.body.includes('GPS'));

  const again = (await add(parent, kids[0], first).expect(201)).body.id;
  await parent.get(`/api/photos/${id}`).expect(404);
  const saved = await PagePhoto.findById(again);
  assert.equal(saved.expiresAt.toISOString(), new Date('2026-12-31T08:00:00+05:30').toISOString());
  assert.ok((await PagePhoto.collection.indexes()).some((i) => i.key.expiresAt === 1 && i.expireAfterSeconds === 0));
  await parent.delete(path(kids[0], first)).expect(200);
  assert.equal(await has(first), null);
});

test('no photo of another child, for a closed day, in a class without photos, or into a full database', async () => {
  const [first] = homework;
  await add(parent, kids[1], first).expect(404);
  await add(app.client(), kids[0], first).expect(401);
  await add(teacher, kids[0], first).expect(401);
  const elsewhere = await Homework.create({ classroom: (await ClassRoom.findOne({ _id: { $ne: room._id } }))._id, subject: 'Art', title: 'x', assignedOn: '2026-12-23', dueOn: DUE });
  await add(parent, kids[0], elsewhere).expect(404);
  assert.equal((await add(parent, kids[0], await Homework.findOne({ classroom: room._id, dueOn: '2026-12-22' })).expect(409)).body.code, 'closed');
  assert.equal((await add(parent, kids[0], first, Buffer.from('%PDF-1.4')).expect(400)).body.code, 'photo_unreadable');
  assert.equal((await add(parent, kids[0], first, Buffer.alloc(800 * 1024)).expect(400)).body.code, 'file_size');
  const { databaseMb } = config;
  config.databaseMb = 0.01;
  try { assert.equal((await add(parent, kids[0], first).expect(507)).body.code, 'photos_full'); } finally { config.databaseMb = databaseMb; }

  const { goal, activities } = (await teacher.get(`/api/classes/${room.id}`).expect(200)).body;
  const settings = (photos) => teacher.put(`/api/classes/${room.id}/settings`).send({ target: goal.target, reward: goal.reward, activities, photos }).expect(200);
  await settings(false);
  assert.equal((await add(parent, kids[0], first).expect(403)).body.code, 'photos_off');
  await settings(true);
  assert.equal(await has(first), null);
});

test('only the class teacher and the subject teacher who gave the homework see a photo', async () => {
  const { passwordHash } = await User.findOne({ email: 'teacher@demo.test' });
  const make = (name, role = 'teacher') => User.create({ name, email: `${name}@demo.test`, role, school: room.school, passwordHash });
  const [art, music] = [await make('art'), await make('music'), await make('head', 'school')];
  await ClassRoom.updateOne({ _id: room._id }, { $push: { subjects: { $each: [{ name: 'Art', teacher: art._id }, { name: 'Music', teacher: music._id }] } } });
  const mine = await Homework.create({ classroom: room._id, subject: 'Art', title: 'Draw', assignedOn: '2026-12-23', dueOn: DUE, by: art._id });
  const { id } = (await add(parent, kids[0], mine).expect(201)).body;
  const shown = async (agent) => {
    const { students } = (await agent.get(`/api/classes/${room.id}/check?day=${DUE}`).expect(200)).body;
    return students[0].items.find((i) => i.homeworkId === mine.id).photo;
  };
  for (const agent of [teacher, await app.signIn('art@demo.test')]) {
    assert.equal(await shown(agent), id);
    await agent.get(`/api/photos/${id}`).expect(200);
  }
  const otherParent = await parentAgent(app, teacher, kids[1]);
  await otherParent.get(`/api/photos/${id}`).expect(404);
  await app.client().get(`/api/photos/${id}`).expect(401);
  for (const agent of [await app.signIn('music@demo.test'), await app.signIn('head@demo.test'), admin]) {
    assert.equal(await shown(agent), null);
    await agent.get(`/api/photos/${id}`).expect(404);
    await agent.delete(`/api/photos/${id}`).expect(404);
  }
  await (await app.signIn('teacher2@demo.test')).get(`/api/photos/${id}`).expect(404);
  assert.ok(await Access.exists({ what: 'Opened notebook photos of class 5-A', by: 'art' }));
  const screen = JSON.stringify((await teacher.get(`/api/classes/${room.id}/panel?day=${DUE}`).expect(200)).body);
  assert.ok(!screen.includes(id));

  await teacher.delete(`/api/photos/${id}`).expect(200);
  assert.equal(await has(mine), null);
});

test('a photo goes with its homework, its phone, its child, its class and the parent’s permission', async () => {
  const [first, second, third] = homework;
  await add(parent, kids[0], first).expect(201);
  await teacher.delete(`/api/homework/${first.id}?again=1`).expect(200);
  assert.equal(await has(first), null);

  await add(parent, kids[0], second).expect(201);
  await parent.delete('/api/parent/me').expect(200);
  assert.equal(await has(second), null);

  const next = await parentAgent(app, teacher, kids[2]);
  await add(next, kids[2], third).expect(201);
  const [{ id }] = (await teacher.get(`/api/classes/${room.id}/students`)).body.find((s) => s.id === kids[2].id).parents;
  await teacher.delete(`/api/parents/${id}/passkeys`).expect(200);
  assert.equal(await has(third, kids[2]), null);

  const mover = await parentAgent(app, teacher, kids[3]);
  await add(mover, kids[3], third).expect(201);
  const to = await ClassRoom.create({ school: room.school, grade: '6', section: 'Z' });
  await admin.put(`/api/students/${kids[3].id}/class`).send({ classId: to.id, rollNo: 1 }).expect(200);
  assert.equal(await PagePhoto.exists({ student: kids[3]._id }), null);

  const leaver = await parentAgent(app, teacher, kids[4]);
  await add(leaver, kids[4], third).expect(201);
  await teacher.delete(`/api/students/${kids[4].id}`).expect(200);
  assert.equal(await PagePhoto.exists({ student: kids[4]._id }), null);
  assert.equal(await SignOff.exists({ student: kids[4]._id }), null);
});

test('a later due day keeps the photo for longer', async () => {
  const kid = kids[5];
  const agent = await parentAgent(app, teacher, kid);
  const h = homework[2];
  await add(agent, kid, h).expect(201);
  await teacher.put(`/api/homework/${h.id}`).send({ subject: h.subject, title: h.title, dueOn: '2026-12-26', again: true }).expect(200);
  assert.equal((await PagePhoto.findOne({ student: kid._id, homework: h._id })).expiresAt.toISOString(), new Date('2027-01-02T08:00:00+05:30').toISOString());
});
