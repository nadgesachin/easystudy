import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import mongoose from 'mongoose';
import request from 'supertest';
import { TEST_MONGODB } from '../scripts/mongodb-version.js';

process.env.APP_ORIGIN = 'http://localhost:4000';
const { createApp } = await import('../src/app.js');
const { clock } = await import('../src/dates.js');
const { seed, DEMO_PASSWORD } = await import('../src/seed.js');

export const setTime = (iso) => { clock.now = () => new Date(iso); };

export async function startApp() {
  const mongo = await MongoMemoryServer.create({ binary: { version: TEST_MONGODB } });
  await mongoose.connect(mongo.getUri('test'));
  await seed();
  const app = createApp();
  return {
    client: () => request.agent(app),
    async signIn(email) {
      const agent = request.agent(app);
      await agent.post('/api/auth/login').send({ email, password: DEMO_PASSWORD }).expect(200);
      return agent;
    },
    async stop() { await mongoose.disconnect(); await mongo.stop(); },
  };
}

const b64 = (b) => Buffer.from(b).toString('base64url');
const sha = (b) => createHash('sha256').update(b).digest();

/** A pretend phone: makes real passkey signatures, so the server's checks run for real. */
export class Phone {
  constructor({ origin = 'http://localhost:4000', userVerified = true } = {}) {
    Object.assign(this, { origin, userVerified, id: randomBytes(16), counter: 0 });
    this.keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  }

  #authData(extra = Buffer.alloc(0), flags = 0) {
    this.counter += 1;
    const head = Buffer.alloc(5);
    head[0] = 0x01 | (this.userVerified ? 0x04 : 0) | flags;
    head.writeUInt32BE(this.counter, 1);
    return Buffer.concat([sha('localhost'), head, extra]);
  }

  #clientData(type, challenge) {
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false }));
  }

  #wrap(response) {
    return { id: b64(this.id), rawId: b64(this.id), type: 'public-key', clientExtensionResults: {}, response };
  }

  register(options) {
    const jwk = this.keys.publicKey.export({ format: 'jwk' });
    const cose = isoCBOR.encode(new Map([
      [1, 2], [3, -7], [-1, 1],
      [-2, new Uint8Array(Buffer.from(jwk.x, 'base64url'))], [-3, new Uint8Array(Buffer.from(jwk.y, 'base64url'))],
    ]));
    const length = Buffer.alloc(2);
    length.writeUInt16BE(this.id.length);
    const authData = this.#authData(Buffer.concat([Buffer.alloc(16), length, this.id, cose]), 0x40);
    return this.#wrap({
      clientDataJSON: b64(this.#clientData('webauthn.create', options.challenge)),
      attestationObject: b64(isoCBOR.encode(new Map([
        ['fmt', 'none'], ['attStmt', new Map()], ['authData', new Uint8Array(authData)],
      ]))),
      transports: ['internal'],
    });
  }

  scan(options) {
    const authData = this.#authData();
    const clientData = this.#clientData('webauthn.get', options.challenge);
    return this.#wrap({
      authenticatorData: b64(authData),
      clientDataJSON: b64(clientData),
      signature: b64(sign('sha256', Buffer.concat([authData, sha(clientData)]), this.keys.privateKey)),
    });
  }
}

/** Registers this child's parent on a pretend phone and gives their signed-in session. */
export async function parentAgent(app, teacher, student) {
  const { body: list } = await teacher.get(`/api/classes/${student.classroom}/students`).expect(200);
  const parent = list.find((s) => s.id === student.id).parents[0];
  const token = (await teacher.post(`/api/parents/${parent.id}/invite`).expect(200)).body.url.split('/').pop();
  const agent = app.client();
  const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true }).expect(200);
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response: new Phone().register(body.options) }).expect(200);
  return agent;
}
