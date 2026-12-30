import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { createInterface } from 'node:readline';
import { open, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { createGunzip, createGzip } from 'node:zlib';
import mongoose from 'mongoose';
import { Access, Change, ClassRoom, Homework, HomeworkFile, LuckyCheck, Notice, Parent, School, SignOff, Student, SupportCase, User } from './models.js';

// Notebook photos live for days and stay out too. Codes and challenges live for minutes, and the server's own keys must never be in a file that travels. So they stay out.
const KEPT = { School, User, ClassRoom, Student, Parent, Homework, HomeworkFile, SignOff, Notice, LuckyCheck, SupportCase, Change, Access };
const MAGIC = Buffer.from('EASYSTUDY-BACKUP-1\n');
const SALT = 16;
const IV = 12;
const TAG = 16;
const HEAD = MAGIC.length + SALT + IV;
const { EJSON } = mongoose.mongo.BSON;
const keyFrom = (password, salt) => promisify(scrypt)(password, salt, 32);

async function* lines(counts) {
  yield `${JSON.stringify({ made: new Date().toISOString() })}\n`;
  for (const [name, Model] of Object.entries(KEPT)) {
    counts[name] = 0;
    for await (const doc of Model.collection.find({})) {
      counts[name] += 1;
      yield `${EJSON.stringify([name, doc], { relaxed: false })}\n`;
    }
  }
  // A file without this last line was cut off.
  yield `${JSON.stringify({ counts })}\n`;
}

/** Everything, one record at a time, so a big school does not fill the server's memory. AES-256-GCM with a key from the password. */
export async function writeBackup(out, password) {
  const salt = randomBytes(SALT);
  const iv = randomBytes(IV);
  const cipher = createCipheriv('aes-256-gcm', await keyFrom(password, salt), iv);
  const counts = {};
  out.write(Buffer.concat([MAGIC, salt, iv]));
  await pipeline(Readable.from(lines(counts)), createGzip(), cipher, async function* addTag(source) {
    yield* source;
    yield cipher.getAuthTag();
  }, out);
  return counts;
}

async function openBackup(path, password) {
  const { size } = await stat(path);
  const file = await open(path);
  const head = Buffer.alloc(HEAD);
  const tag = Buffer.alloc(TAG);
  try {
    if (size < HEAD + TAG) throw new Error('This is not an easyStudy backup');
    await file.read(head, 0, HEAD, 0);
    await file.read(tag, 0, TAG, size - TAG);
  } finally { await file.close(); }
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('This is not an easyStudy backup');
  const key = await keyFrom(password, head.subarray(MAGIC.length, MAGIC.length + SALT));
  return () => {
    const decipher = createDecipheriv('aes-256-gcm', key, head.subarray(MAGIC.length + SALT));
    decipher.setAuthTag(tag);
    return [createReadStream(path, { start: HEAD, end: size - TAG - 1 }), decipher, createGunzip()];
  };
}

async function eachLine(streams, use) {
  await pipeline(...streams, async (source) => {
    for await (const line of createInterface({ input: Readable.from(source), crlfDelay: Infinity })) if (line) await use(line);
  });
}

/** Reads the whole file first, so a wrong password or a damaged file changes nothing. Only into an empty database. */
export async function restoreBackup(path, password) {
  const read = await openBackup(path, password);
  let last = '';
  try {
    await eachLine(read(), (line) => { last = line; });
  } catch {
    throw new Error('The password is wrong or the file is damaged');
  }
  const { counts } = JSON.parse(last);
  if (!counts) throw new Error('The file is not complete');
  // A new portal has already made its school list and first admin. Those give way; real work never does.
  for (const Model of [ClassRoom, Student, Parent, Homework]) {
    if (await Model.exists({})) throw new Error('This database already has classes or homework. Restore only into an empty one.');
  }
  for (const Model of Object.values(KEPT)) { await Model.deleteMany({}); await Model.init(); }
  let batch = [];
  let name = '';
  const flush = async () => { if (batch.length) await KEPT[name].collection.insertMany(batch); batch = []; };
  await eachLine(read(), async (line) => {
    const row = EJSON.parse(line, { relaxed: false });
    if (!Array.isArray(row)) return;
    if (row[0] !== name || batch.length >= (name === 'HomeworkFile' ? 5 : 500)) await flush();
    [name] = row;
    if (!KEPT[name]) throw new Error('This backup is from a newer version of easyStudy');
    batch.push(row[1]);
  });
  await flush();
  return counts;
}
