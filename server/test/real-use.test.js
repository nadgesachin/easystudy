import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { Phone, setTime, startApp } from './helpers.js';
import { visitSelf } from '../src/awake.js';
import { restoreBackup } from '../src/backup.js';
import { config } from '../src/config.js';
import { ClassRoom, Homework, HomeworkFile, Notice, Parent, School, Secret, SignOff, State, Student, User } from '../src/models.js';
import { sendReminders, transport } from '../src/reminder.js';
import { DEMO_PASSWORD } from '../src/seed.js';
import { firstStart } from '../src/setup.js';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const whole = (res, done) => { const parts = []; res.on('data', (p) => parts.push(p)); res.on('end', () => done(null, Buffer.concat(parts))); };
const NOON = '2026-12-29T12:00:00+05:30'; // a Tuesday

async function newParent(teacher, student) {
  const parent = await Parent.create({ name: 'New Parent', relation: 'mother', students: [student._id] });
  const { body } = await teacher.post(`/api/parents/${parent.id}/invite`).expect(200);
  const token = body.url.split('/').pop();
  const agent = app.client();
  const phone = new Phone();
  const { body: start } = await agent.post(`/api/invite/${token}/options`).send({ consent: true }).expect(200);
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: start.challengeId, response: phone.register(start.options) }).expect(200);
  return { agent, id: parent._id };
}

test('the portal visits its own address in school and evening hours only', async () => {
  config.awake.url = 'https://portal.example';
  const seen = [];
  const get = async (url) => { seen.push(url); };
  try {
    for (const [time, expected] of [['06:29', false], ['06:30', true], ['21:59', true], ['22:30', false], ['02:00', false]]) {
      setTime(`2026-12-29T${time}:00+05:30`);
      assert.equal(await visitSelf(get), expected, time);
    }
    assert.deepEqual(new Set(seen), new Set(['https://portal.example/api/health']));
    setTime(NOON);
    assert.equal(await visitSelf(async () => { throw new Error('down'); }), false);
  } finally { config.awake.url = ''; }
  assert.equal(await visitSelf(get), false);
});

test('a teacher can say that a day has no homework, and homework takes it back', async () => {
  setTime(NOON);
  const teacher = await app.signIn('teacher@demo.test');
  const [{ id }] = (await teacher.get('/api/classes')).body;
  const child = await Student.findOne({ classroom: id });
  const { agent } = await newParent(teacher, child);
  const free = async () => (await agent.get('/api/parent/home').expect(200)).body.children[0].free;
  const day = '2027-01-08';
  assert.deepEqual(await free(), []);
  await teacher.put(`/api/classes/${id}/free`).send({ day, free: true }).expect(200);
  assert.deepEqual(await free(), [day]);
  await teacher.post(`/api/classes/${id}/homework`).field({ subject: 'Maths', title: 'Page 1', dueOn: day }).expect(201);
  assert.deepEqual(await free(), []);
  assert.equal((await teacher.put(`/api/classes/${id}/free`).send({ day, free: true }).expect(400)).body.code, 'has_homework');
  await teacher.put(`/api/classes/${id}/free`).send({ day: '2026-12-01', free: true }).expect(400);
  const other = await app.signIn('teacher2@demo.test');
  await other.put(`/api/classes/${id}/free`).send({ day: '2027-01-09', free: true }).expect(404);
});

test('a parent who takes back consent leaves nothing behind but the child’s homework record', async () => {
  const teacher = await app.signIn('teacher@demo.test');
  const [{ id }] = (await teacher.get('/api/classes')).body;
  const child = await Student.findOne({ classroom: id }).sort('-rollNo');
  const { agent, id: parentId } = await newParent(teacher, child);
  const homework = await Homework.findOne({ classroom: id });
  await SignOff.updateOne({ homework: homework._id, student: child._id }, { $set: { answer: 'self', via: 'passkey', parent: parentId, credentialId: 'x' } }, { upsert: true });
  await agent.post(`/api/parent/children/${child.id}/seen`).expect(200);
  await app.client().delete('/api/parent/me').expect(401);
  await agent.delete('/api/parent/me').expect(200);
  await agent.get('/api/parent/home').expect(401);
  const left = await Parent.findById(parentId).lean();
  assert.deepEqual([left.passkeys, left.push, left.consentAt], [[], [], undefined]);
  const sign = await SignOff.findOne({ homework: homework._id, student: child._id }).lean();
  assert.deepEqual([sign.answer, sign.parent, sign.credentialId], ['self', undefined, undefined]);
  assert.equal(await Notice.exists({ seenBy: parentId }), null);
});

test('wrong passwords for one login do not lock out the rest of the staff room', async () => {
  const agent = app.client();
  const login = (email, password) => agent.post('/api/auth/login').send({ email, password });
  for (let i = 0; i < 10; i += 1) await login('nobody@demo.test', 'wrong').expect(401);
  assert.equal((await login('nobody@demo.test', 'wrong').expect(429)).body.code, 'too_many');
  await login('teacher2@demo.test', DEMO_PASSWORD).expect(200);
});

test('the System page and backup are for the main admin only', async () => {
  const teacher = await app.signIn('teacher@demo.test');
  await teacher.get('/api/system').expect(403);
  await teacher.post('/api/system/backup').send({ current: DEMO_PASSWORD, password: 'a long password' }).expect(403);
  await teacher.delete('/api/system/old-files').expect(403);
  await app.client().get('/api/system').expect(401);
  const { body } = await (await app.signIn('admin@demo.test')).get('/api/system').expect(200);
  assert.ok(body.database.bytes > 0 && body.database.limit === 512 * 1024 * 1024);
  assert.equal(body.backup, null);
  assert.ok(!JSON.stringify(body).includes(config.jwtSecret));
});

test('photos of old homework can be cleared, the homework stays', async () => {
  setTime(NOON);
  const admin = await app.signIn('admin@demo.test');
  const { _id: classroom } = await ClassRoom.findOne();
  const make = async (dueOn) => Homework.create({ classroom, subject: 'EVS', title: 'Old', assignedOn: dueOn, dueOn, file: (await HomeworkFile.create({ classroom, name: 'a.png', mime: 'image/png', data: Buffer.alloc(1000) }))._id });
  const [old, recent] = [await make('2026-09-01'), await make('2026-12-20')];
  assert.equal((await admin.get('/api/system')).body.oldFiles.count, 1);
  assert.equal((await admin.delete('/api/system/old-files').expect(200)).body.removed, 1);
  assert.equal((await Homework.findById(old._id)).file, undefined);
  assert.ok(await HomeworkFile.exists({ _id: (await Homework.findById(recent._id)).file }));
});

test('the evening round is noted for the System page', async () => {
  setTime('2026-12-29T19:45:00+05:30');
  Object.assign(config.push, { publicKey: 'x', privateKey: 'y' });
  const send = transport.send;
  transport.send = async () => {};
  try {
    const child = await Student.findOne();
    await Homework.create({ classroom: child.classroom, subject: 'Hindi', title: 'Read', assignedOn: '2026-12-29', dueOn: '2026-12-30' });
    await Parent.create({ name: 'P', relation: 'father', students: [child._id], push: [{ endpoint: 'https://fcm.googleapis.com/a', keys: { p256dh: 'a', auth: 'b' }, lang: 'en' }] });
    await sendReminders();
  } finally { transport.send = send; }
  assert.equal((await State.findById('reminder').lean()).value.sent, 1);
});

test('a locked-out main admin gets one new password, once', async () => {
  config.firstAdmin = { email: 'admin@demo.test', password: '' };
  config.adminReset = 'reset-password-1';
  const { passwordHash } = await User.findOne({ email: 'admin@demo.test' });
  try {
    await firstStart();
    const agent = app.client();
    await agent.post('/api/auth/login').send({ email: 'admin@demo.test', password: 'reset-password-1' }).expect(200);
    await agent.get('/api/system').expect(403); // an own password comes first
    await agent.post('/api/auth/password').send({ current: 'reset-password-1', password: 'kite river seven' }).expect(200);
    await firstStart(); // the value is still set at the next start
    await app.client().post('/api/auth/login').send({ email: 'admin@demo.test', password: 'kite river seven' }).expect(200);
  } finally { config.adminReset = ''; await User.updateOne({ email: 'admin@demo.test' }, { $set: { passwordHash }, $unset: { mustChangePassword: 1 } }); }
});

test('a backup goes back into an empty database exactly, and only with its password', async () => {
  const admin = await app.signIn('admin@demo.test');
  const ask = (body) => admin.post('/api/system/backup').send(body);
  await ask({ current: DEMO_PASSWORD, password: 'short' }).expect(400);
  assert.equal((await ask({ current: 'wrong', password: 'file password' }).expect(400)).body.code, 'wrong_password');
  const { body: file } = await ask({ current: DEMO_PASSWORD, password: 'file password' }).buffer(true).parse(whole).expect(200);
  const child = await Student.findOne().lean();
  assert.ok(!file.includes(child.name));
  const path = join(tmpdir(), `easystudy-${process.pid}.backup`);
  const models = { School, User, ClassRoom, Student, Parent, Homework, HomeworkFile, SignOff, Notice };
  const all = async () => JSON.stringify(await Promise.all(Object.values(models).map((M) => M.collection.find().sort('_id').toArray())));
  const before = await all();
  try {
    await writeFile(path, file);
    await assert.rejects(restoreBackup(path, 'file password'), /already has classes/);
    await mongoose.connection.dropDatabase();
    await School.create({ name: 'Made at the first start', code: 'X' });
    await assert.rejects(restoreBackup(path, 'other password'), /password is wrong/);
    assert.equal(await School.countDocuments(), 1);
    const counts = await restoreBackup(path, 'file password');
    assert.ok(counts.Student > 0 && counts.HomeworkFile > 0);
    assert.equal(await all(), before);
    assert.equal(await Secret.countDocuments(), 0); // the server's keys never travel
    await app.signIn('teacher@demo.test');
    await Student.create({ classroom: child.classroom, name: 'Twin', rollNo: child.rollNo }).then(() => assert.fail('indexes are missing'), (err) => assert.equal(err.code, 11000));
    await mongoose.connection.dropDatabase();
    const broken = Buffer.from(file); broken[broken.length >> 1] ^= 1;
    await writeFile(path, broken);
    await assert.rejects(restoreBackup(path, 'file password'), /damaged/);
  } finally { await rm(path, { force: true }); }
});
