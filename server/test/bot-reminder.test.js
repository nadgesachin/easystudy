import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Phone, setTime, startApp } from './helpers.js';
import { config } from '../src/config.js';
import { ClassRoom, Homework, Parent, SignOff, Student } from '../src/models.js';
import { isPushAddress, sendReminders, transport } from '../src/reminder.js';
import { hideNames, soundKey } from '../src/names.js';

const at = (time) => setTime(`2026-12-23T${time}:00+05:30`); // Wednesday
let app; let teacher; let other; let room;
const sent = [];
before(async () => {
  at('18:00');
  app = await startApp();
  Object.assign(config.push, { publicKey: 'public', privateKey: 'private' });
  transport.send = async (to, body) => { sent.push({ to: to.endpoint, ...JSON.parse(body) }); };
  [teacher, other] = await Promise.all([app.signIn('teacher@demo.test'), app.signIn('teacher2@demo.test')]);
  room = await ClassRoom.findOne({ grade: '5' });
});
after(() => app.stop());

async function join(rollNo) {
  const student = await Student.findOne({ classroom: room._id, rollNo });
  const parent = await Parent.findOne({ students: student._id });
  const { body: invite } = await teacher.post(`/api/parents/${parent.id}/invite`);
  const token = invite.url.split('/').pop();
  const agent = app.client();
  const { body } = await agent.post(`/api/invite/${token}/options`).send({ consent: true });
  await agent.post(`/api/invite/${token}/verify`).send({ challengeId: body.challengeId, response: new Phone().register(body.options) }).expect(200);
  return { agent, student, parent };
}
const phone = (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'p', auth: 'a' }, lang: 'hi' });
const sign = async (student) => SignOff.insertMany((await Homework.find({ classroom: room._id, dueOn: '2026-12-24' }))
  .map((h) => ({ homework: h._id, student: student._id, answer: 'self', via: 'dummy' })));

test('the reminder goes once, in the evening, only to parents who have not signed', async () => {
  const [a, b] = [await join(1), await join(2)];
  await a.agent.post('/api/parent/reminder').send(phone('a')).expect(200);
  await b.agent.post('/api/parent/reminder').send(phone('b')).expect(200);
  assert.equal(sent.length, 2, 'each phone gets one message that it works');
  sent.length = 0;
  await sign(b.student);

  at('19:29');
  assert.equal(await sendReminders(), 0);
  at('19:30');
  await Promise.all([sendReminders(), sendReminders()]); // two servers at once
  await sendReminders();
  assert.deepEqual(sent.map((m) => m.to), [phone('a').endpoint]);
  assert.ok(!JSON.stringify(sent).includes(a.student.name.split(' ')[0]), 'no child name on a locked phone');

  setTime('2026-12-24T23:00:00+05:30'); // too late in the evening
  assert.equal(await sendReminders(), 0);
  at('18:00');
});

test('a phone belongs to one parent, and dead or removed phones are forgotten', async () => {
  const [a, b] = [await join(3), await join(4)];
  await a.agent.post('/api/parent/reminder').send(phone('shared')).expect(200);
  await b.agent.post('/api/parent/reminder').send(phone('shared')).expect(200);
  const phones = async (p) => (await Parent.findById(p.parent.id)).push.length;
  assert.deepEqual([await phones(a), await phones(b)], [0, 1]);
  await a.agent.delete('/api/parent/reminder').send(phone('shared')).expect(200);
  assert.equal(await phones(b), 1, 'a parent cannot turn off someone else’s reminder');

  const working = transport.send;
  transport.send = async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }); };
  const { body } = await b.agent.post('/api/parent/reminder').send(phone('shared')).expect(200);
  transport.send = working;
  assert.equal(body.sent, false);
  assert.equal(await phones(b), 0);

  await b.agent.post('/api/parent/reminder').send(phone('shared')).expect(200);
  await teacher.delete(`/api/parents/${b.parent.id}/passkeys`).expect(200);
  assert.equal(await phones(b), 0);
});

test('reminders are sent only to real push services', async () => {
  const { agent } = await join(5);
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8443/x', 'x', { $gt: '' }]) {
    assert.equal(isPushAddress(endpoint), false);
    await agent.post('/api/parent/reminder').send({ ...phone('x'), endpoint }).expect(400);
  }
  await app.client().post('/api/parent/reminder').send(phone('x')).expect(401);
});

test('names are found in Hindi and English letters, ordinary words stay', () => {
  for (const [en, hi] of [['Aarav', 'आरव'], ['Ananya', 'अनन्या'], ['Kavya', 'काव्या'], ['Meera', 'मीरा'], ['Rohan', 'रोहन'], ['Nikhil', 'निखिल'], ['Chirag', 'चिराग'],
    ['Pooja', 'पूजा'], ['Farhan', 'फरहान'], ['Isha', 'ईशा'], ['Jay', 'जय'], ['Yash', 'यश'], ['Harsh', 'हर्ष']]) {
    assert.equal(soundKey(en), soundKey(hi), `${en} = ${hi}`);
  }
  const names = ['Aarav Patel', 'Meera Dubla', 'Isha Halpati'];
  assert.equal(hideNames('आरव और Meera ने इस मेरा गाँव वाला काम नहीं किया', names, 'X'), 'X और X ने इस मेरा गाँव वाला काम नहीं किया');
});

test('chat needs a key, stays inside the class and sends no names', async () => {
  const url = `/api/classes/${room.id}/chat`;
  const ask = { text: 'आरव को एक पहेली सुनाओ', day: '2026-12-23', history: [{ from: 'bot', text: 'Hi Kavya!' }] };
  await teacher.post(url).send(ask).expect(503);

  const requests = [];
  let answer = { choices: [{ message: { content: '**ज़रूर!** ऐसा क्या है जो\nबिना पैर चलता है?' } }] };
  const fake = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ auth: req.headers.authorization, body });
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify(answer));
  });
  await new Promise((done) => { fake.listen(0, '127.0.0.1', done); });
  const original = { ...config.openRouter };
  Object.assign(config.openRouter, { key: 'test-key', url: `http://127.0.0.1:${fake.address().port}/` });
  try {
    await other.post(url).send(ask).expect(404);
    await app.client().post(url).send(ask).expect(401);
    const { body } = await teacher.post(url).send(ask).expect(200);
    assert.equal(body.reply, 'ज़रूर! ऐसा क्या है जो बिना पैर चलता है?');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].auth, 'Bearer test-key');
    assert.ok(!/आरव|Kavya/.test(requests[0].body));
    assert.equal(JSON.parse(requests[0].body).provider.data_collection, 'deny');

    answer = { error: { message: 'secret detail' } };
    const failed = await teacher.post(url).send(ask).expect(502);
    assert.ok(!JSON.stringify(failed.body).includes('secret'));
  } finally {
    Object.assign(config.openRouter, original);
    fake.close();
  }
});
