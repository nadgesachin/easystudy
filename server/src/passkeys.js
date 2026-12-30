import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { config } from './config.js';
import { Challenge, Parent } from './models.js';
import { bad, HttpError, id } from './http.js';

const FIVE_MINUTES = 5 * 60 * 1000;
const failed = () => new HttpError(400, 'scan_failed', 'Face or fingerprint check failed. Please try again.');

async function remember(kind, options, { parent, payload } = {}) {
  const saved = await Challenge.create({
    kind,
    challenge: options.challenge,
    parent,
    payload,
    expiresAt: new Date(Date.now() + FIVE_MINUTES),
  });
  return { challengeId: saved.id, options };
}

/** Each challenge works once: it is deleted as it is read. */
async function consume(kind, challengeId, parentId) {
  const filter = { _id: id(challengeId, 'challengeId'), kind };
  if (parentId) filter.parent = parentId;
  const found = await Challenge.findOneAndDelete(filter);
  if (!found || found.expiresAt < new Date()) {
    throw new HttpError(400, 'challenge_expired', 'This request has expired. Please try again.');
  }
  return found;
}

export async function registrationOptions(parent) {
  const options = await generateRegistrationOptions({
    rpName: 'easyStudy',
    rpID: config.rpId,
    userID: new TextEncoder().encode(parent.id),
    userName: parent.name,
    userDisplayName: parent.name,
    attestationType: 'none',
    excludeCredentials: parent.passkeys.map((p) => ({ id: p.credentialId, transports: p.transports })),
    // "required" makes the phone ask for face, fingerprint or its screen lock every time.
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return remember('register', options, { parent: parent._id });
}

export async function verifyRegistration(parent, { challengeId, response }) {
  const saved = await consume('register', challengeId, parent._id);
  let result;
  try {
    result = await verifyRegistrationResponse({
      response,
      expectedChallenge: saved.challenge,
      expectedOrigin: config.origin,
      expectedRPID: config.rpId,
      requireUserVerification: true,
    });
  } catch {
    throw failed();
  }
  if (!result.verified) throw failed();
  const { credential } = result.registrationInfo;
  // Two people with the same key could sign for each other.
  if (await Parent.exists({ 'passkeys.credentialId': credential.id })) throw failed();
  return {
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports ?? [],
    createdAt: new Date(),
  };
}

export async function authenticationOptions(kind, { parent, payload } = {}) {
  const options = await generateAuthenticationOptions({
    rpID: config.rpId,
    userVerification: 'required',
    allowCredentials: parent?.passkeys.map((p) => ({ id: p.credentialId, transports: p.transports })) ?? [],
  });
  return remember(kind, options, { parent: parent?._id, payload });
}

export async function verifyAuthentication(kind, { challengeId, response }, parentId) {
  const saved = await consume(kind, challengeId, parentId);
  if (typeof response?.id !== 'string') throw bad('Passkey response is missing');
  const filter = { 'passkeys.credentialId': response.id };
  if (parentId) filter._id = parentId;
  const parent = await Parent.findOne(filter);
  if (!parent) throw new HttpError(400, 'unknown_passkey', 'This phone is not registered');
  const passkey = parent.passkeys.find((p) => p.credentialId === response.id);

  let result;
  try {
    result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: saved.challenge,
      expectedOrigin: config.origin,
      expectedRPID: config.rpId,
      requireUserVerification: true,
      credential: {
        id: passkey.credentialId,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: passkey.transports,
      },
    });
  } catch {
    throw failed();
  }
  if (!result.verified) throw failed();
  await Parent.updateOne(
    { _id: parent._id, 'passkeys.credentialId': passkey.credentialId },
    { $set: { 'passkeys.$.counter': result.authenticationInfo.newCounter } },
  );
  return { parent, credentialId: passkey.credentialId, payload: saved.payload };
}
