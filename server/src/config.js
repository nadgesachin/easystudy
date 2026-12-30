import 'dotenv/config';

// Render counts too: without NODE_ENV the portal would sign cookies with the key that is printed below.
const production = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
// Render gives its own address in RENDER_EXTERNAL_URL.
const origin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';


if (production && !origin.startsWith('https://')) {
  throw new Error('APP_ORIGIN must be the https:// address of the portal in production');
}

export const config = {
  production,
  port: Number(process.env.PORT || 4000),
  // Empty = every device on the network can reach the server.
  host: process.env.HOST || undefined,
  mongoUri: process.env.MONGODB_URI || (production ? '' : 'mongodb://127.0.0.1:27017/easystudy'),
  // Optional: the DNH ICT portal's database, used only to read its school list.
  portalMongoUri: process.env.PORTAL_MONGODB_URI || '',
  portalDbName: process.env.PORTAL_DB_NAME || '', // only if the address does not name the database
  jwtSecret: process.env.JWT_SECRET || (production ? '' : 'dev-only-secret-change-me'),
  // The address people open in the browser. Passkeys are tied to its host name,
  // so changing it later means every parent has to register again.
  origin,
  rpId: process.env.RP_ID || new URL(origin).hostname,
  // Sign-off for a day closes at this time (India time) on the due date.
  cutoff: process.env.SIGNOFF_CUTOFF || '08:00',
  // On a host that sleeps without visitors, the portal visits itself in these hours (India time). KEEP_AWAKE=off stops it.
  awake: {
    url: process.env.KEEP_AWAKE === 'off' || process.env.DEMO ? '' : process.env.RENDER_EXTERNAL_URL || '',
    from: '06:30', to: '22:30',
  },
  // Space in the database, for the System page. MongoDB Atlas gives 512 MB for free.
  databaseMb: Number(process.env.DATABASE_MB || 512),
  // For a main admin who is locked out: signs ADMIN_EMAIL in once with this, see setup.js.
  adminReset: process.env.ADMIN_RESET_PASSWORD || '',
  firstAdmin: { email: process.env.ADMIN_EMAIL || '', password: process.env.ADMIN_PASSWORD || '' },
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
    // The second spelling is the one the customChatbot project uses, so its line can be copied as it is.
    key: process.env.OPENROUTER_API_KEY || process.env.OpenRouter_API_KEY || '',
    model: process.env.OPENROUTER_MODEL || '',
  },
};
