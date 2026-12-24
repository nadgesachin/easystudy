import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';
import { config } from '../src/config.js';
import { ClassRoom, DEFAULT_ACTIVITIES, DEFAULT_REWARD, OLD_ACTIVITIES, OLD_REWARD, School, User } from '../src/models.js';
import { firstStart } from '../src/setup.js';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

test('the first start makes an admin, schools and lasting keys, and later starts change nothing', async () => {
  await Promise.all([User.deleteMany({}), School.deleteMany({})]);
  config.firstAdmin = { email: 'Boss@School.example', password: 'a-long-password' };
  const start = async () => {
    config.jwtSecret = '';
    Object.assign(config.push, { publicKey: '', privateKey: '' });
    await firstStart();
    return [config.jwtSecret, config.push.publicKey, config.push.privateKey];
  };
  const keys = await start();
  assert.ok(keys.every((k) => k.length > 30));
  assert.equal(await School.countDocuments(), 48);
  config.firstAdmin.password = 'another-password';
  assert.deepEqual(await start(), keys);
  assert.equal(await User.countDocuments(), 1);
  await app.client().post('/api/auth/login').send({ email: 'boss@school.example', password: 'a-long-password' }).expect(200);
});

test('a start turns the old Hindi defaults into English, but keeps what a teacher wrote', async () => {
  const own = [...OLD_ACTIVITIES.slice(1), 'My own'];
  const [old, changed] = await ClassRoom.find().limit(2);
  await ClassRoom.updateOne({ _id: old._id }, { activities: OLD_ACTIVITIES, 'goal.reward': OLD_REWARD, 'goal.target': 70 });
  await ClassRoom.updateOne({ _id: changed._id }, { activities: own, 'goal.reward': 'Picnic' });
  await firstStart();
  const [a, b] = await Promise.all([ClassRoom.findById(old._id), ClassRoom.findById(changed._id)]);
  assert.deepEqual([[...a.activities], a.goal.reward, a.goal.target], [DEFAULT_ACTIVITIES, DEFAULT_REWARD, 70]);
  assert.deepEqual([[...b.activities], b.goal.reward], [own, 'Picnic']);
});
