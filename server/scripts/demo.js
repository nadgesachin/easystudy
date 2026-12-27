// One command to try the portal: a temporary MongoDB, dummy data and the server.
// Everything is erased when it stops.
import 'dotenv/config';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { generateVAPIDKeys } from 'web-push';
import { TEST_MONGODB } from './mongodb-version.js';

// Anyone can open a demo on the internet, and the usual password is printed in the README.
if (process.env.NODE_ENV === 'production' && !process.env.DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD: this demo is on the internet');

const mongo = await MongoMemoryServer.create({ binary: { version: TEST_MONGODB }, instance: { args: ['--wiredTigerCacheSizeGB', '0.25'] } });
process.env.MONGODB_URI = mongo.getUri('easystudy');
process.env.DEMO = '1';
process.env.PORT ||= '4000';
process.env.HOST ||= '127.0.0.1'; // the demo passwords are public, so only this computer can open it
process.env.APP_ORIGIN ||= process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT}`;

if (!process.env.VAPID_PUBLIC_KEY) {
  const keys = generateVAPIDKeys();
  Object.assign(process.env, { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey });
}

const { seed, DEMO_PASSWORD } = await import('../src/seed.js');
await import('../src/index.js');
await seed();
console.log(`
Open  ${process.env.APP_ORIGIN}
Teacher: teacher@demo.test   Admin: admin@demo.test   Password: ${DEMO_PASSWORD}
`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await mongo.stop(); process.exit(0); });
