import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { ipKeyGenerator } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from './config.js';
import { ClassRoom, Parent, User } from './models.js';

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const bad = (message, code = 'invalid') => new HttpError(400, code, message);
export const notFound = (what = 'Not found') => new HttpError(404, 'not_found', what);

/** Accept only plain strings, so a JSON object can never reach a database query. */
export function str(value, name, { optional = false, max = 500 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return '';
    throw bad(`${name} is required`);
  }
  if (typeof value !== 'string') throw bad(`${name} must be text`);
  const v = value.trim();
  if (!v && !optional) throw bad(`${name} is required`);
  if (v.length > max) throw bad(`${name} is too long`);
  return v;
}

/** Checks a new password and returns its hash. */
export async function newPassword(value) {
  const password = str(value, 'Password');
  if (password.length < 8) throw bad('Password needs at least 8 characters');
  // bcrypt reads only the first 72 bytes; Hindi letters take 3 bytes each.
  if (Buffer.byteLength(password) > 72) throw bad('Password is too long');
  return bcrypt.hash(password, 10);
}

const EASY = ['password', 'easystudy', 'qwerty', 'qwertyuiop', 'asdfghjkl', 'admin', 'administrator', 'teacher', 'school', 'welcome', 'iloveyou', 'india', 'bharat', 'letmein', 'abc', 'abcd', 'abcdef', 'abcdefgh', 'namaste', 'test'];

/** For a password that a person chooses: the ones that are guessed first, in general and for this person. */
export function refuseEasy(value, { name, email }) {
  const password = String(value).toLowerCase();
  const [login] = email.split('@');
  const own = [...name.toLowerCase().split(/[^\p{L}\p{M}]+/u), name.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, ''), login.replace(/[^a-z]+/g, '')];
  const letters = password.replace(/[^\p{L}\p{M}]+/gu, '');
  const easy = !letters ? password.length < 12 : [...EASY, ...own].includes(letters) || new Set(password).size < 4 || (login.length > 3 && password.includes(login));
  if (easy) throw bad('This password is easy to guess. Use three or four words that do not belong together.', 'easy_password');
}

/**
 * Whose limit to count. Render puts Cloudflare in front, which writes the visitor's own address into this header;
 * without it everybody would seem to come from Cloudflare and share one limit.
 */
export const visitor = (req) => ipKeyGenerator((process.env.RENDER && req.get('cf-connecting-ip')) || req.ip);

export const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

export function id(value, name = 'id') {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) throw bad(`${name} is not valid`);
  return value;
}

// Staff and parents have separate cookies, so signing in as one never signs the other out.
const COOKIES = { staff: 'es_staff', parent: 'es_parent', panel: 'es_panel' };

export function startSession(res, kind, claims, days) {
  const token = jwt.sign(claims, config.jwtSecret, { expiresIn: `${days}d`, audience: kind });
  res.cookie(COOKIES[kind], token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    maxAge: days * 86400000,
  });
}
export const passwordMark = (user) => user.passwordHash.slice(-10);
/** One day, or a month on the person's own phone ("keep"). */
export const signInStaff = (res, user, keep = false) => startSession(res, 'staff', { sub: user.id, pw: passwordMark(user), keep }, keep ? 30 : 1);
export const endSession = (res, kind) => res.clearCookie(COOKIES[kind]);

function claimsFrom(req, kind) {
  try {
    return jwt.verify(req.cookies?.[COOKIES[kind]] ?? '', config.jwtSecret, { algorithms: ['HS256'], audience: kind });
  } catch {
    return null;
  }
}

/** Attach the signed-in people, if any. Looks them up each time so removals apply at once. */
export async function loadSession(req, _res, next) {
  const staff = claimsFrom(req, 'staff');
  const parent = claimsFrom(req, 'parent');
  if (staff) {
    const user = await User.findById(staff.sub);
    // A new password signs out every other device.
    if (user && staff.pw === passwordMark(user)) Object.assign(req, { user, keepSignedIn: staff.keep === true });
  }
  // A phone the teacher has removed loses access even if its cookie is still valid.
  if (parent) req.parent = await Parent.findOne({ _id: parent.sub, 'passkeys.credentialId': parent.cid });
  const panel = claimsFrom(req, 'panel');
  if (panel) req.panel = await ClassRoom.findOne({ _id: panel.sub, 'panels.key': panel.key }).populate('school', 'name code');
  next();
}

export function need(...roles) {
  return (req, _res, next) => {
    if (req.parent && roles.includes('parent')) return next();
    if (req.panel && roles.includes('panel')) return next();
    if (req.user && roles.includes(req.user.role)) {
      if (req.user.mustChangePassword) throw new HttpError(403, 'change_password', 'Choose your own password first');
      return next();
    }
    // Signed in as the other kind of person still means "not signed in" here.
    if (roles.includes('parent') || !req.user) throw new HttpError(401, 'signed_out', 'Please sign in');
    throw new HttpError(403, 'forbidden', 'You do not have access to this');
  };
}

/** The classes a staff member reaches: all, those of their school, or their own. */
export function classFilter({ role, school, _id }) {
  if (role === 'admin') return {};
  return role === 'school' ? { school } : { $or: [{ teacher: _id }, { 'subjects.teacher': _id }] };
}

/** Classes out of reach look the same as missing ones. */
export async function ownClass(req, classId) {
  // Some routes also let in parents or screens, so the first password is checked here once more.
  if (req.user.mustChangePassword) throw new HttpError(403, 'change_password', 'Choose your own password first');
  const room = await ClassRoom.findOne({ _id: id(String(classId), 'class'), ...classFilter(req.user) }).populate('school', 'name code');
  if (!room) throw notFound('Class not found');
  return room;
}

/** Children, parents and settings belong to the class teacher and the admins, not to subject teachers. */
export const managesClass = (user, room) => user.role !== 'teacher' || user._id.equals(room.teacher);

/** The notes of a support plan are for the class teacher alone, not even for the admins. */
export const isClassTeacher = (user, room) => user._id.equals(room.teacher);

export async function managedClass(req, classId) {
  const room = await ownClass(req, classId);
  if (!managesClass(req.user, room)) throw new HttpError(403, 'class_teacher_only', 'Only the class teacher can do this');
  return room;
}

/** Easy to read aloud or copy from paper: no letters and digits that look alike. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const handoutPassword = () => Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');

/** Logins without a real mailbox end like this. People may leave the ending out when they sign in. */
export const LOGIN_DOMAIN = '@easystudy.local';
export const loginEmail = (typed) => { const email = String(typed).trim().toLowerCase(); return email.includes('@') ? email : email + LOGIN_DOMAIN; };
