import { config } from './config.js';
import { createApp } from './app.js';
import { startReminders } from './reminder.js';
import { connect, firstStart } from './setup.js';

await connect();
// The demo fills its own database.
if (config.production) await firstStart();
createApp().listen(config.port, config.host, () => console.log(`easyStudy API: http://localhost:${config.port}`));
startReminders();
