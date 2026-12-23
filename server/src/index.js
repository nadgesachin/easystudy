import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { startReminders } from './reminder.js';

await mongoose.connect(config.mongoUri);
createApp().listen(config.port, config.host, () => console.log(`easyStudy API: http://localhost:${config.port}`));
startReminders();
