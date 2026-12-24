import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { ClassRoom, School, Student, User } from '../models.js';
import { bad, id, need, newPassword, notFound, ownClass, str } from '../http.js';
import { className } from '../status.js';
import { syncSchools } from '../schools/source.js';

export const admin = Router();
admin.use(need('admin', 'school'));
const everySchool = need('admin');

/** An admin teacher reaches only their own school. Others look the same as missing ones. */
async function ownSchool(req, schoolId) {
  const school = await School.findById(id(schoolId));
  if (!school || (req.user.role === 'school' && !school._id.equals(req.user.school))) throw notFound('School not found');
  return school;
}

// Read aloud or copied from paper, so without letters and digits that look alike.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const handoutPassword = () => Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');


const loginState = (head) => (!head ? 'none' : head.mustChangePassword ? 'unused' : 'used');

admin.get('/schools', everySchool, async (_req, res) => {
  const [schools, counts, heads] = await Promise.all([
    School.find().sort('name').lean(),
    ClassRoom.aggregate([{ $group: { _id: '$school', n: { $sum: 1 } } }]),
    User.find({ role: 'school' }).lean(),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  const headOf = new Map(heads.map((h) => [String(h.school), h]));
  res.json(schools.map((s) => ({
    id: s._id, name: s.name, code: s.code, block: s.block, district: s.district, source: s.source, classes: byId.get(String(s._id)) ?? 0,
    login: loginState(headOf.get(String(s._id))),
  })));
});

admin.post('/schools/sync', everySchool, async (_req, res) => res.json(await syncSchools()));

admin.get('/schools/:id', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const [rooms, teachers] = await Promise.all([
    ClassRoom.find({ school: school._id }).sort('grade section').populate('teacher', 'name email'),
    User.find({ school: school._id, role: 'teacher' }).sort('name'),
  ]);
  const counts = await Student.aggregate([
    { $match: { classroom: { $in: rooms.map((r) => r._id) } } },
    { $group: { _id: '$classroom', n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  const head = req.user.role === 'admin' ? await User.findOne({ school: school._id, role: 'school' }) : null;
  res.json({
    ...(req.user.role === 'admin' && { login: { state: loginState(head), email: head?.email } }),
    id: school._id, name: school.name, code: school.code, block: school.block,
    classes: rooms.map((r) => ({
      id: r.id, name: className(r), students: byId.get(r.id) ?? 0,
      teacher: r.teacher ? { id: r.teacher.id, name: r.teacher.name, email: r.teacher.email } : null,
    })),
    teachers: teachers.map((t) => ({ id: t.id, name: t.name, email: t.email })),
  });
});

admin.post('/schools/:id/teachers', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const name = str(req.body.name, 'Name', { max: 80 });
  const email = str(req.body.email, 'Email', { max: 160 }).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw bad('Email is not valid');
  const teacher = await User.create({
    name, email, role: 'teacher', school: school._id, passwordHash: await newPassword(req.body.password),
  });
  res.status(201).json({ id: teacher.id });
});

admin.post('/schools/:id/classes', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const teacher = await User.findOne({ _id: id(req.body.teacherId, 'teacher'), school: school._id, role: 'teacher' });
  if (!teacher) throw bad('Choose a teacher from this school');
  const room = await ClassRoom.create({
    school: school._id,
    teacher: teacher._id,
    grade: str(req.body.grade, 'Class', { max: 20 }),
    section: str(req.body.section, 'Section', { max: 10 }).toUpperCase(),
  });
  res.status(201).json({ id: room.id });
});

/**
 * Logins for the admin teachers of these schools. Passwords are returned this once and kept only as hashes.
 * renew: '' leaves existing logins alone, 'unused' replaces passwords nobody has changed yet, 'any' replaces all.
 */
admin.post('/school-logins', everySchool, async (req, res) => {
  const { schoolIds, renew = '' } = req.body;
  // A few at a time, because hashing is slow on a small server.
  if (!Array.isArray(schoolIds) || !schoolIds.length || schoolIds.length > 8) throw bad('Send 1 to 8 schools');
  if (!['', 'unused', 'any'].includes(renew)) throw bad('renew is not valid');
  const schools = await School.find({ _id: { $in: schoolIds.map((s) => id(s, 'school')) } }).sort('name');
  const logins = [];
  for (const school of schools) {
    const head = await User.findOne({ school: school._id, role: 'school' });
    if (head && !(renew === 'any' || (renew === 'unused' && head.mustChangePassword))) continue;
    const password = handoutPassword();
    const login = head ?? new User({
      name: 'School admin', role: 'school', school: school._id,
      email: `${school.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@easystudy.local`,
    });
    login.set({ passwordHash: await newPassword(password), mustChangePassword: true });
    await login.save();
    logins.push({ school: school.name, code: school.code, email: login.email, password });
  }
  res.status(201).json(logins);
});

/** For a teacher who forgot theirs. It also signs them out everywhere. */
admin.put('/teachers/:id/password', async (req, res) => {
  const teacher = await User.findOne({ _id: id(req.params.id), role: 'teacher' });
  if (!teacher || (req.user.role === 'school' && !req.user.school.equals(teacher.school))) throw notFound('Teacher not found');
  teacher.passwordHash = await newPassword(req.body.password);
  await teacher.save();
  res.json({ ok: true });
});

admin.put('/classes/:id/teacher', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const teacher = await User.findOne({ _id: id(req.body.teacherId, 'teacher'), school: room.school._id, role: 'teacher' });
  if (!teacher) throw bad('Choose a teacher from this school');
  room.teacher = teacher._id;
  await room.save();
  res.json({ ok: true });
});
