import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { noteAccess } from '../access.js';
import { User } from '../models.js';
import { endSession, HttpError, loginEmail, newPassword, refuseEasy, signInStaff, str } from '../http.js';

export const auth = Router();

// Compared against when the email is unknown, so both cases take the same time.
const NO_USER_HASH = bcrypt.hashSync('no such user', 10);

auth.post('/login', async (req, res) => {
  const email = loginEmail(str(req.body.email, 'Email'));
  const password = str(req.body.password, 'Password', { max: 72 });
  const user = await User.findOne({ email });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? NO_USER_HASH);
  // Not waited for when it failed: the answer must not take longer for logins that exist.
  if (user && !ok) noteAccess(user, 'Wrong password');
  if (!user || !ok) throw new HttpError(401, 'wrong_login', 'Email or password is wrong');
  await noteAccess(user, 'Signed in');
  signInStaff(res, user, req.body.keep === true);
  res.json({ role: user.role, name: user.name });
});

auth.post('/password', async (req, res) => {
  // Not need(): this is the one thing a person with a handed-out password may do.
  if (!req.user) throw new HttpError(401, 'signed_out', 'Please sign in');
  const current = str(req.body.current, 'Current password', { max: 200 });
  if (!await bcrypt.compare(current, req.user.passwordHash)) throw new HttpError(400, 'wrong_password', 'The current password is wrong');
  if (req.body.password === current) throw new HttpError(400, 'same_password', 'Choose a password different from the current one');
  const passwordHash = await newPassword(req.body.password);
  refuseEasy(req.body.password, req.user);
  req.user.passwordHash = passwordHash;
  req.user.mustChangePassword = undefined;
  await req.user.save();
  await noteAccess(req.user, 'Changed the password');
  signInStaff(res, req.user, req.keepSignedIn);
  res.json({ ok: true });
});

auth.post('/logout', (req, res) => {
  endSession(res, req.body.kind === 'parent' ? 'parent' : 'staff');
  res.json({ ok: true });
});

auth.get('/me', (req, res) => res.json({
  staff: req.user ? {
    role: req.user.role, name: req.user.name, school: req.user.school, mustChangePassword: Boolean(req.user.mustChangePassword),
  } : null,
  parent: req.parent ? { name: req.parent.name } : null,
}));
