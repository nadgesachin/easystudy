// Creates the first admin on a real database. The password is shown once.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from '../src/config.js';
import { User } from '../src/models.js';

const [email, name = 'Admin'] = process.argv.slice(2);
if (!/^\S+@\S+\.\S+$/.test(email ?? '')) {
  console.error('Usage: npm run create-admin -- admin@school.example "Full Name"');
  process.exit(1);
}
await mongoose.connect(config.mongoUri);
await User.init();
if (await User.exists({ email: email.toLowerCase() })) {
  console.error('This email already has an account.');
  process.exitCode = 1;
} else {
  const password = randomBytes(9).toString('base64url');
  await User.create({ name, email, role: 'admin', passwordHash: await bcrypt.hash(password, 10) });
  console.log(`Admin created: ${email}\nPassword (shown only now): ${password}`);
}
await mongoose.disconnect();
