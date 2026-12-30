import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { HttpError, loadSession, loginEmail, visitor } from './http.js';
import { State } from './models.js';
import { auth } from './routes/auth.js';
import { admin } from './routes/admin.js';
import { classes } from './routes/classes.js';
import { parents } from './routes/parents.js';
import { photos } from './routes/photos.js';
import { panel } from './routes/panel.js';
import { bot } from './routes/bot.js';
import { system } from './routes/system.js';
import { support } from './routes/support.js';
import { web } from './web.js';

export function createApp() {
  const app = express();
  if (config.production) app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:'], 'upgrade-insecure-requests': config.production ? [] : null } },
  }));
  // The classroom screen listens; nothing here ever needs the camera or the place.
  app.use((_req, res, next) => { res.set('Permissions-Policy', 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)'); next(); });
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use((req, _res, next) => { req.body ??= {}; next(); });
  const slowDown = (limit, keyGenerator, more) => rateLimit({ windowMs: 15 * 60 * 1000, limit, keyGenerator, standardHeaders: true, legacyHeaders: false, message: { code: 'too_many', message: 'Too many tries. Please wait 15 minutes.' }, ...more });
  // A whole staff room shares one address, so wrong passwords are counted per login, and per address only far higher.
  const login = (req) => `${visitor(req)} ${loginEmail(req.body.email).slice(0, 160)}`;
  api.use('/auth/login', slowDown(200, visitor, { skipSuccessfulRequests: true }), slowDown(10, login, { skipSuccessfulRequests: true }));
  api.use('/auth/password', slowDown(60, visitor));
  api.use('/system/backup', slowDown(10, visitor));
  // Each of these writes to the database before anybody has signed in. High, because a whole village can share one address.
  api.use('/parent/login', slowDown(1000, visitor));
  api.use(loadSession);
  api.get('/health', (_req, res) => res.json({ ok: true }));
  api.get('/contact', async (_req, res) => res.json({ text: (await State.findById('contact').lean())?.value?.text ?? '' }));
  api.use('/auth', auth);
  api.use('/admin', admin);
  api.use('/system', system);
  // Parents first: these routes check access one by one, the teacher router checks at its door.
  api.use(parents);
  api.use(photos);
  api.use(panel);
  api.use(bot);
  api.use(support);
  api.use(classes);
  api.use((_req, _res, next) => next(new HttpError(404, 'not_found', 'Not found')));
  app.use('/api', api);

  // After "npm run build", one server gives both the app and the API.
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (existsSync(dist)) app.use(web(dist));

  app.use((err, _req, res, _next) => {
    let { status, code, message } = err;
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      [status, code, message] = [400, 'invalid', Object.values(err.errors ?? {})[0]?.message ?? 'Some details are not valid'];
    } else if (err.code === 11000) {
      [status, code, message] = [409, 'duplicate', 'This already exists'];
    } else if (err.name === 'MulterError') {
      [status, code, message] = [400, 'file_size', 'This file is too big'];
    }
    if (!(err instanceof HttpError) && (!status || status >= 500)) {
      console.error(err);
      [status, code, message] = [500, 'server', 'Something went wrong. Please try again.'];
    }
    res.status(status).json({ code, message });
  });
  return app;
}
