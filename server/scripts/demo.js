// One command to try the portal: a temporary MongoDB, dummy data and the server.
// Everything is erased when it stops.
import { MongoMemoryServer } from 'mongodb-memory-server-core';

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('easystudy');
process.env.PORT ||= '4000';
process.env.APP_ORIGIN ||= `http://localhost:${process.env.PORT}`;

const { seed, DEMO_PASSWORD } = await import('../src/seed.js');
await import('../src/index.js');
await seed();
console.log(`
Open  ${process.env.APP_ORIGIN}
Teacher: teacher@demo.test   Admin: admin@demo.test   Password: ${DEMO_PASSWORD}
`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await mongo.stop(); process.exit(0); });
