import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';
import { config } from '../src/config.js';
import { School, User } from '../src/models.js';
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
