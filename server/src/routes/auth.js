import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { endSession, HttpError, startSession, str } from '../http.js';

export const auth = Router();

// Compared against when the email is unknown, so both cases take the same time.
const NO_USER_HASH = bcrypt.hashSync('no such user', 10);

auth.post('/login', async (req, res) => {
  const email = str(req.body.email, 'Email').toLowerCase();
  const password = str(req.body.password, 'Password', { max: 72 });
  const user = await User.findOne({ email });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? NO_USER_HASH);
  if (!user || !ok) throw new HttpError(401, 'wrong_login', 'Email or password is wrong');
  startSession(res, 'staff', { sub: user.id }, 1);
  res.json({ role: user.role, name: user.name });
});

auth.post('/logout', (req, res) => {
  endSession(res, req.body.kind === 'parent' ? 'parent' : 'staff');
  res.json({ ok: true });
});

auth.get('/me', (req, res) => res.json({
  staff: req.user ? { role: req.user.role, name: req.user.name } : null,
  parent: req.parent ? { name: req.parent.name } : null,
}));
