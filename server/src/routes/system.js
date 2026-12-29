import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { writeBackup } from '../backup.js';
import { addDays, clock, today } from '../dates.js';
import { bad, need, str } from '../http.js';
import { Homework, HomeworkFile, Parent, State } from '../models.js';
import { reminderOn } from '../reminder.js';

export const system = Router();
system.use(need('admin'));

/** Photos and PDFs fill a free database first. After this many days nobody needs them; the homework itself stays. */
const FILE_DAYS = 60;

async function oldFiles() {
  const before = addDays(today(), -FILE_DAYS);
  const files = await Homework.distinct('file', { file: { $ne: null }, dueOn: { $lt: before } });
  const [sum] = await HomeworkFile.aggregate([{ $match: { _id: { $in: files } } }, { $group: { _id: null, bytes: { $sum: { $bsonSize: '$$ROOT' } }, count: { $sum: 1 } } }]);
  return { files, count: sum?.count ?? 0, bytes: sum?.bytes ?? 0 };
}

system.get('/', async (_req, res) => {
  const started = Date.now();
  await mongoose.connection.db.command({ ping: 1 });
  const answerMs = Date.now() - started;
  const [stats, phones, states, old] = await Promise.all([
    mongoose.connection.db.stats(), Parent.countDocuments({ 'push.0': { $exists: true } }),
    State.find({ _id: { $in: ['reminder', 'backup'] } }).lean(), oldFiles(),
  ]);
  const state = Object.fromEntries(states.map((s) => [s._id, { at: s.at, ...s.value }]));
  res.json({
    // Atlas counts records and indexes against its limit.
    database: { answerMs, bytes: stats.dataSize + stats.indexSize, limit: config.databaseMb * 1024 * 1024 },
    reminder: { on: reminderOn(), time: config.reminderTime, phones, last: state.reminder ?? null },
    backup: state.backup ?? null,
    oldFiles: { days: FILE_DAYS, count: old.count, bytes: old.bytes },
    awake: config.awake.url ? { from: config.awake.from, to: config.awake.to } : null,
    bot: Boolean(config.openRouter.key), portal: Boolean(config.portalMongoUri), upHours: Math.floor(process.uptime() / 3600),
  });
});

/** The file holds every child's records, so the admin proves who they are again, and it leaves the server encrypted. */
system.post('/backup', async (req, res) => {
  const current = str(req.body.current, 'Your password', { max: 200 });
  const password = str(req.body.password, 'Password for the file', { max: 200 });
  if (password.length < 10) throw bad('The password for the file needs at least 10 characters');
  if (!await bcrypt.compare(current, req.user.passwordHash)) throw bad('Your password is wrong', 'wrong_password');
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="easystudy-${today()}.backup"` });
  try {
    const counts = await writeBackup(res, password);
    await State.updateOne({ _id: 'backup' }, { $set: { at: clock.now(), value: { students: counts.Student } } }, { upsert: true });
  } catch (err) {
    // The headers are gone, so a broken connection is the only way to say that this file is not whole.
    console.error('Backup failed:', err.name);
    res.destroy();
  }
});

system.delete('/old-files', async (_req, res) => {
  const { files } = await oldFiles();
  await Homework.updateMany({ file: { $in: files } }, { $unset: { file: 1 } }, { timestamps: false });
  const { deletedCount } = await HomeworkFile.deleteMany({ _id: { $in: files } });
  res.json({ removed: deletedCount });
});
