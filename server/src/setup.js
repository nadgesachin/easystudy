import mongoose from 'mongoose';
import { generateVAPIDKeys } from 'web-push';
import { randomBytes } from 'node:crypto';
import { config } from './config.js';
import { newPassword } from './http.js';
import { ClassRoom, DEFAULT_ACTIVITIES, DEFAULT_REWARD, OLD_ACTIVITIES, OLD_REWARD, School, Secret, User } from './models.js';
import { syncSchools } from './schools/source.js';

export async function connect() {
  if (!config.mongoUri) throw new Error('MONGODB_URI is not set');
  // An address copied from Atlas names no database, and MongoDB would then use "test".
  const named = /^[^:]+:\/\/[^/]+\/[^?]+/.test(config.mongoUri);
  await mongoose.connect(config.mongoUri, named ? {} : { dbName: 'easystudy' });
}

/** Keys that are not in the environment are made once and kept in the database, so a restart signs nobody out. */
async function loadSecrets() {
  if (!config.jwtSecret) config.jwtSecret = await keep('jwt', () => randomBytes(48).toString('hex'));
  if (!config.push.publicKey || !config.push.privateKey) Object.assign(config.push, await keep('push', generateVAPIDKeys));
}

async function keep(name, make) {
  // Two servers starting together must end up with the same key: the first one saved wins.
  await Secret.updateOne({ _id: name }, { $setOnInsert: { value: make() } }, { upsert: true }).catch((err) => { if (err.code !== 11000) throw err; });
  return (await Secret.findById(name).lean()).value;
}

/** On an empty database: the first admin, from ADMIN_EMAIL and ADMIN_PASSWORD, and the school list. */
export async function firstStart() {
  await loadSecrets();
  // Only untouched defaults; anything a teacher wrote stays.
  await ClassRoom.updateMany({ activities: OLD_ACTIVITIES }, { $set: { activities: DEFAULT_ACTIVITIES } });
  await ClassRoom.updateMany({ 'goal.reward': OLD_REWARD }, { $set: { 'goal.reward': DEFAULT_REWARD } });
  const { email, password } = config.firstAdmin;
  if (!await User.exists({ role: 'admin' })) {
    if (email && password) {
      await User.init();
      await User.create({ name: 'Admin', email, role: 'admin', passwordHash: await newPassword(password) });
      console.log('First admin created from ADMIN_EMAIL');
    } else console.log('There is no admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD, or run create-admin');
  }
  if (!await School.exists({})) await syncSchools().catch(() => syncSchools({ builtIn: true }));
}
