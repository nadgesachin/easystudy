import mongoose from 'mongoose';
import { config } from '../src/config.js';
import { syncSchools } from '../src/schools/source.js';

await mongoose.connect(config.mongoUri);
try {
  console.log('School list updated:', await syncSchools());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
await mongoose.disconnect();
