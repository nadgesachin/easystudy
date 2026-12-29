// Puts a backup from the System page into an empty database, the one in MONGODB_URI.
//   BACKUP_PASSWORD='...' npm run restore -- /path/to/easystudy-2026-12-30.backup
import mongoose from 'mongoose';
import { restoreBackup } from '../src/backup.js';
import { connect } from '../src/setup.js';

const [path] = process.argv.slice(2);
const password = process.env.BACKUP_PASSWORD;
if (!path || !password) {
  console.error("Usage: BACKUP_PASSWORD='the password of the backup' npm run restore -- file.backup");
  process.exit(1);
}
await connect();
try {
  const counts = await restoreBackup(path, password);
  console.log(`Restored: ${Object.entries(counts).map(([name, n]) => `${n} ${name}`).join(', ')}`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
await mongoose.disconnect();
