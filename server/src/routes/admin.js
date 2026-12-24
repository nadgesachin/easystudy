import { Router } from 'express';
import { ClassRoom, School, Student, User } from '../models.js';
import { bad, id, need, newPassword, notFound, str } from '../http.js';
import { className } from '../status.js';
import { syncSchools } from '../schools/source.js';

export const admin = Router();
admin.use(need('admin'));

admin.get('/schools', async (_req, res) => {
  const [schools, counts] = await Promise.all([
    School.find().sort('name').lean(),
    ClassRoom.aggregate([{ $group: { _id: '$school', n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json(schools.map((s) => ({
    id: s._id, name: s.name, code: s.code, block: s.block, district: s.district, source: s.source, classes: byId.get(String(s._id)) ?? 0,
  })));
});

admin.post('/schools/sync', async (_req, res) => res.json(await syncSchools()));

admin.get('/schools/:id', async (req, res) => {
  const school = await School.findById(id(req.params.id)).lean();
  if (!school) throw notFound('School not found');
  const [rooms, teachers] = await Promise.all([
    ClassRoom.find({ school: school._id }).sort('grade section').populate('teacher', 'name email'),
    User.find({ school: school._id, role: 'teacher' }).sort('name'),
  ]);
  const counts = await Student.aggregate([
    { $match: { classroom: { $in: rooms.map((r) => r._id) } } },
    { $group: { _id: '$classroom', n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({
    id: school._id, name: school.name, code: school.code, block: school.block,
    classes: rooms.map((r) => ({
      id: r.id, name: className(r), students: byId.get(r.id) ?? 0,
      teacher: r.teacher ? { id: r.teacher.id, name: r.teacher.name, email: r.teacher.email } : null,
    })),
    teachers: teachers.map((t) => ({ id: t.id, name: t.name, email: t.email })),
  });
});

admin.post('/schools/:id/teachers', async (req, res) => {
  const school = await School.findById(id(req.params.id));
  if (!school) throw notFound('School not found');
  const name = str(req.body.name, 'Name', { max: 80 });
  const email = str(req.body.email, 'Email', { max: 160 }).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw bad('Email is not valid');
  const teacher = await User.create({
    name, email, role: 'teacher', school: school._id, passwordHash: await newPassword(req.body.password),
  });
  res.status(201).json({ id: teacher.id });
});

admin.post('/schools/:id/classes', async (req, res) => {
  const school = await School.findById(id(req.params.id));
  if (!school) throw notFound('School not found');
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

/** For a teacher who forgot theirs. It also signs them out everywhere. */
admin.put('/teachers/:id/password', async (req, res) => {
  const teacher = await User.findOne({ _id: id(req.params.id), role: 'teacher' });
  if (!teacher) throw notFound('Teacher not found');
  teacher.passwordHash = await newPassword(req.body.password);
  await teacher.save();
  res.json({ ok: true });
});

admin.put('/classes/:id/teacher', async (req, res) => {
  const room = await ClassRoom.findById(id(req.params.id));
  if (!room) throw notFound('Class not found');
  const teacher = await User.findOne({ _id: id(req.body.teacherId, 'teacher'), school: room.school, role: 'teacher' });
  if (!teacher) throw bad('Choose a teacher from this school');
  room.teacher = teacher._id;
  await room.save();
  res.json({ ok: true });
});
