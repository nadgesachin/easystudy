import { sendNotification } from 'web-push';
import { config } from './config.js';
import { Homework, Parent, SignOff, State, Student } from './models.js';
import { clock, isOpen, isSaturday, istTime, today } from './dates.js';
import { statusOf } from './status.js';

export const reminderOn = () => Boolean(config.push.publicKey && config.push.privateKey);

// Phones give us the address to send to, so only the browsers' own push services are accepted.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export function isPushAddress(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const clockTime = (time) => { const [h, m] = time.split(':'); return `${h % 12 || 12}:${m}`; };

// Messages can appear on a locked phone, so they never carry the child's name.
const MESSAGES = {
  reminder: {
    hi: { title: 'होमवर्क साइन करना बाकी है', body: `बस देख लीजिए कि काम हुआ या नहीं, फिर साइन कर दीजिए। सवाल जाँचने की ज़रूरत नहीं। समय सुबह ${clockTime(config.cutoff)} बजे तक है।` },
    en: { title: 'Homework is waiting for your sign', body: `Just see if it was done, then sign. No need to check the answers. You have until ${clockTime(config.cutoff)} in the morning.` },
  },
  notice: {
    hi: { title: 'टीचर का मैसेज', body: 'पढ़ने के लिए easyStudy खोलें।' },
    en: { title: 'Message from the teacher', body: 'Open easyStudy to read it.' },
  },
  explained: {
    hi: { title: 'टीचर ने फिर से समझाया', body: 'जो सवाल समझ नहीं आया था, वह आज क्लास में समझाया गया।' },
    en: { title: 'The teacher explained it again', body: 'The question that was hard was explained in class today.' },
  },
  changed: {
    hi: { title: 'होमवर्क बदला गया है', body: 'टीचर ने होमवर्क ठीक किया है। एक बार फिर देखकर साइन कर दीजिए।' },
    en: { title: 'The homework was changed', body: 'The teacher corrected the homework. Please look and sign once more.' },
  },
  removed: {
    hi: { title: 'एक होमवर्क हटाया गया है', body: 'टीचर ने एक होमवर्क वापस ले लिया है। आपको कुछ नहीं करना है।' },
    en: { title: 'A homework was taken back', body: 'The teacher removed one homework. There is nothing you need to do.' },
  },
  weekly: {
    hi: { title: 'हफ़्ते का सार तैयार है', body: 'इस हफ़्ते होमवर्क कैसा रहा, easyStudy में देखें।' },
    en: { title: 'The week at a glance', body: 'Open easyStudy to see how homework went this week.' },
  },
  started: {
    hi: { title: 'रिमाइंडर चालू हो गया', body: `साइन करना बाकी होगा तो शाम ${clockTime(config.reminderTime)} बजे याद दिलाएँगे।` },
    en: { title: 'Reminder is on', body: `We will remind you at ${clockTime(config.reminderTime)} in the evening, only if homework is not signed.` },
  },
};

// Replaced in tests, so they never contact a real push service.
export const transport = { send: (...args) => sendNotification(...args) };

/** Sends to one phone. Returns false if the phone no longer accepts messages. */
export async function notify(parentId, phone, kind) {
  try {
    await transport.send(
      { endpoint: phone.endpoint, keys: { p256dh: phone.keys.p256dh, auth: phone.keys.auth } },
      JSON.stringify({ kind, ...MESSAGES[kind][phone.lang === 'hi' ? 'hi' : 'en'] }),
      { vapidDetails: config.push, TTL: 3 * 3600, urgency: 'high', timeout: 10000 },
    );
    return true;
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) {
      await Parent.updateOne({ _id: parentId }, { $pull: { push: { endpoint: phone.endpoint } } });
    } else {
      console.error('Reminder not sent:', err.statusCode ?? err.code ?? err.name);
    }
    return false;
  }
}

/** At most one message a day: a reminder if some open homework is not signed, otherwise the week's summary on Saturday. */
export async function sendReminders() {
  const now = istTime();
  if (!reminderOn() || now < config.reminderTime || now >= config.reminderEnd) return 0;
  const day = today();
  const parents = await Parent.find({ 'push.0': { $exists: true }, remindedOn: { $ne: day } }).lean();
  if (!parents.length) return 0;

  const students = await Student.find({ _id: { $in: parents.flatMap((p) => p.students) } }).lean();
  const homework = (await Homework.find({ classroom: { $in: students.map((s) => s.classroom) }, dueOn: { $gte: day } }).lean())
    .filter((h) => isOpen(h.dueOn));
  const signOffs = await SignOff.find({ homework: { $in: homework.map((h) => h._id) }, student: { $in: students.map((s) => s._id) } }).lean();
  const byKey = new Map(signOffs.map((s) => [`${s.homework}:${s.student}`, s]));
  const waiting = new Set(students
    .filter((s) => homework.some((h) => h.classroom.equals(s.classroom) && statusOf(byKey.get(`${h._id}:${s._id}`)) === 'unsigned'))
    .map((s) => String(s._id)));

  let sent = 0;
  for (const parent of parents) {
    const kind = parent.students.some((s) => waiting.has(String(s))) ? 'reminder' : isSaturday(day) ? 'weekly' : null;
    if (!kind) continue;
    // Claim the parent first, so two servers running together cannot both send.
    const claim = await Parent.updateOne({ _id: parent._id, remindedOn: { $ne: day } }, { $set: { remindedOn: day } });
    if (!claim.modifiedCount) continue;
    const results = await Promise.all(parent.push.map((phone) => notify(parent._id, phone, kind)));
    if (results.some(Boolean)) sent += 1;
  }
  if (sent) await State.updateOne({ _id: 'reminder' }, { $set: { at: clock.now(), value: { sent } } }, { upsert: true });
  return sent;
}

/** Tells these parents' phones that something is waiting. The message itself stays off the lock screen. */
export async function tellParents(studentIds, kind = 'notice') {
  if (!reminderOn()) return;
  const parents = await Parent.find({ students: { $in: studentIds }, 'push.0': { $exists: true } }).lean();
  const phones = parents.flatMap((p) => p.push.map((phone) => [p._id, phone]));
  for (let i = 0; i < phones.length; i += 10) await Promise.all(phones.slice(i, i + 10).map(([id, phone]) => notify(id, phone, kind)));
}

export function startReminders() {
  if (!reminderOn()) return console.log('Evening reminder is off: VAPID keys are not set');
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try { await sendReminders(); } catch (err) { console.error('Reminder round failed:', err.name); } finally { running = false; }
  }, 60000).unref();
}
