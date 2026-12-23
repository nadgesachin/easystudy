import 'dotenv/config';

const production = process.env.NODE_ENV === 'production';
const origin = process.env.APP_ORIGIN || 'http://localhost:5173';

if (production && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

export const config = {
  production,
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/easystudy',
  // Optional: the DNH ICT portal's database, used only to read its school list.
  portalMongoUri: process.env.PORTAL_MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  // The address people open in the browser. Passkeys are tied to its host name,
  // so changing it later means every parent has to register again.
  origin,
  rpId: process.env.RP_ID || new URL(origin).hostname,
  // Sign-off for a day closes at this time (India time) on the due date.
  cutoff: process.env.SIGNOFF_CUTOFF || '08:00',
  inviteDays: 7,
  // Parents who have not signed get one message a day in this window (India time).
  reminderTime: process.env.REMINDER_TIME || '19:30',
  reminderEnd: '22:00',
  push: {
    subject: process.env.VAPID_SUBJECT || origin,
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
  },
  // Free chat with the panel bot. Without a key only the built-in commands work.
  openRouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    key: process.env.OPENROUTER_API_KEY || '',
    model: process.env.OPENROUTER_MODEL || '',
  },
};
