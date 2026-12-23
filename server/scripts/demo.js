// One command to try the portal: a temporary MongoDB, dummy data and the server.
// Everything is erased when it stops.
import 'dotenv/config';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { generateVAPIDKeys } from 'web-push';

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('easystudy');
process.env.PORT ||= '4000';
process.env.APP_ORIGIN ||= `http://localhost:${process.env.PORT}`;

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
