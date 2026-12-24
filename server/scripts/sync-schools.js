import mongoose from 'mongoose';
import { connect } from '../src/setup.js';
import { syncSchools } from '../src/schools/source.js';

await connect();
try {
  console.log('School list updated:', await syncSchools());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
await mongoose.disconnect();
