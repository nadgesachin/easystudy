import mongoose from 'mongoose';
import { connect } from '../src/setup.js';
import { seed, DEMO_PASSWORD } from '../src/seed.js';
import { User } from '../src/models.js';

await connect();
if ((await User.exists({})) && !process.argv.includes('--reset')) {
  console.log('The database already has data. To erase it and load dummy data, run: npm run seed -- --reset');
} else {
  console.log('Dummy data loaded:', await seed());
  console.log(`Logins: admin@demo.test, teacher@demo.test (password ${DEMO_PASSWORD})`);
}
await mongoose.disconnect();
