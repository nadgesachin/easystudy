import { Router } from 'express';
import { Access, Change, ClassRoom, Homework, HomeworkFile, LuckyCheck, Notice, PagePhoto, Parent, School, SignOff, Student, SupportCase, User } from '../models.js';
import { bad, handoutPassword, HttpError, id, isObject, LOGIN_DOMAIN, need, newPassword, notFound, ownClass, str } from '../http.js';
import { addDays, clock, isDay, isOpen, nextSchoolDay, today } from '../dates.js';
import { beforeJoining, className, statusOf } from '../status.js';
import { noteChange } from '../changes.js';
import { accessView } from '../access.js';
import { weekLoad } from '../load.js';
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

const loginState = (head) => (!head ? 'none' : head.mustChangePassword ? 'unused' : 'used');

/** Per class: children, children with a registered parent, homework given in the last 7 days, and the last day it was given. */
async function classNumbers(rooms) {
  const ids = rooms.map((r) => r._id);
  const [students, phones, homework] = await Promise.all([
    Student.find({ classroom: { $in: ids } }).select('classroom').lean(),
    Parent.distinct('students', { 'passkeys.0': { $exists: true } }),
    Homework.aggregate([{ $match: { classroom: { $in: ids }, assignedOn: { $gte: addDays(today(), -30) } } },
      { $group: { _id: '$classroom', last: { $max: '$assignedOn' }, week: { $sum: { $cond: [{ $gt: ['$assignedOn', addDays(today(), -7)] }, 1, 0] } } } }]),
  ]);
  const withPhone = new Set(phones.map(String));
  const numbers = new Map(ids.map((x) => [String(x), { students: 0, registered: 0, week: 0, last: null }]));
  for (const s of students) {
    const n = numbers.get(String(s.classroom));
    n.students += 1;
    if (withPhone.has(String(s._id))) n.registered += 1;
  }
  for (const h of homework) Object.assign(numbers.get(String(h._id)), { week: h.week, last: h.last });
  return numbers;
}

admin.get('/schools', everySchool, async (_req, res) => {
  const [schools, rooms, heads] = await Promise.all([
    School.find().sort('name').lean(),
    ClassRoom.find().select('school').lean(),
    User.find({ role: 'school' }).lean(),
  ]);
  const numbers = await classNumbers(rooms);
  const headOf = new Map(heads.map((h) => [String(h.school), h]));
  res.json(schools.map((s) => {
    const own = rooms.filter((r) => r.school.equals(s._id)).map((r) => numbers.get(String(r._id)));
    const sum = (key) => own.reduce((n, r) => n + r[key], 0);
    return {
      id: s._id, name: s.name, code: s.code, block: s.block, district: s.district, source: s.source, login: loginState(headOf.get(String(s._id))),
      classes: own.length, students: sum('students'), registered: sum('registered'), week: sum('week'),
      last: own.map((r) => r.last).filter(Boolean).sort().at(-1) ?? null,
    };
  }));
});

/** For a school that is not on the list. */
admin.post('/schools', everySchool, async (req, res) => {
  const name = str(req.body.name, 'School name', { max: 200 });
  const code = str(req.body.code, 'Code', { optional: true, max: 40 }) || `NEW-${Date.now().toString(36).toUpperCase()}`;
  const school = await School.create({ name, code, block: str(req.body.block, 'Block', { optional: true, max: 100 }) });
  res.status(201).json({ id: school.id });
});

admin.post('/schools/sync', everySchool, async (_req, res) => res.json(await syncSchools()));

admin.get('/schools/:id', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const [rooms, teachers] = await Promise.all([
    ClassRoom.find({ school: school._id }).sort('grade section').populate('teacher', 'name email'),
    User.find({ school: school._id, role: 'teacher' }).sort('name'),
  ]);
  const now = today();
  const holidays = (school.holidays ?? []).filter((h) => h.day >= now).sort((a, b) => a.day.localeCompare(b.day));
  const nextDue = nextSchoolDay(now, holidays.map((h) => h.day));
  const [numbers, ready] = await Promise.all([classNumbers(rooms), Homework.distinct('classroom', { classroom: { $in: rooms.map((r) => r._id) }, dueOn: nextDue })]);
  const head = req.user.role === 'admin' ? await User.findOne({ school: school._id, role: 'school' }) : null;
  res.json({
    ...(req.user.role === 'admin' && { login: { state: loginState(head), email: head?.email } }),
    id: school._id, name: school.name, code: school.code, block: school.block, today: now, nextDue, holidays,
    classes: rooms.map((r) => ({
      id: r.id, grade: r.grade, section: r.section, name: className(r), ...numbers.get(r.id), ready: r.freeDays.includes(nextDue) || ready.some((x) => x.equals(r._id)),
      teacher: r.teacher ? { id: r.teacher.id, name: r.teacher.name, email: r.teacher.email } : null,
      subjects: r.subjects.map((s) => ({ name: s.name, teacherId: s.teacher })),
    })),
    teachers: teachers.map((t) => ({ id: t.id, name: t.name, email: t.email, login: loginState(t) })),
  });
});

admin.put('/schools/:id/holidays', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  if (!Array.isArray(req.body.holidays) || req.body.holidays.length > 100) throw bad('Holidays are missing');
  const holidays = req.body.holidays.map((h) => {
    if (!isObject(h) || !isDay(h.day)) throw bad('Holiday date is not valid');
    return { day: h.day, name: str(h.name, 'Holiday name', { max: 60 }) };
  });
  if (new Set(holidays.map((h) => h.day)).size !== holidays.length) throw bad('A date is in the list twice');
  await School.updateOne({ _id: school._id }, { $set: { holidays } });
  await noteChange(req, school, `Changed the holidays (${holidays.length} in the list)`);
  res.json({ ok: true });
});

/** Not every teacher has an email address, so a login ID is made from the name and school code. */
async function freeLogin(name, school) {
  const word = name.toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ')[0] || 'teacher';
  const code = school.code.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  for (let n = 1; ; n += 1) {
    const email = `${word}${n > 1 ? n : ''}.${code}${LOGIN_DOMAIN}`;
    if (!await User.exists({ email })) return email;
  }
}

/** The password is made here, returned once, and replaced by the teacher's own at the first sign-in. */
admin.post('/schools/:id/teachers', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const name = str(req.body.name, 'Name', { max: 80 });
  const given = str(req.body.email, 'Email', { optional: true, max: 160 }).toLowerCase();
  if (given && !/^\S+@\S+\.\S+$/.test(given)) throw bad('Email is not valid');
  if (given && await User.exists({ email: given })) throw new HttpError(409, 'duplicate', 'This email already has a login');
  if (!given && await User.exists({ school: school._id, name })) throw new HttpError(409, 'duplicate', 'A teacher with this name is already here');
  const email = given || await freeLogin(name, school);
  const password = handoutPassword();
  const teacher = await User.create({ name, email, role: 'teacher', school: school._id, passwordHash: await newPassword(password), mustChangePassword: true });
  await noteChange(req, school, `Added teacher ${name}`);
  res.status(201).json({ id: teacher.id, name, email, password });
});

/** A teacher of this school, for admins who reach it. */
async function ownTeacher(req, teacherId) {
  const teacher = await User.findOne({ _id: id(teacherId), role: 'teacher' });
  if (!teacher || (req.user.role === 'school' && !req.user.school.equals(teacher.school))) throw notFound('Teacher not found');
  return teacher;
}

admin.delete('/teachers/:id', async (req, res) => {
  const teacher = await ownTeacher(req, req.params.id);
  const room = await ClassRoom.findOne({ teacher: teacher._id });
  if (room) throw bad(`This is the class teacher of ${className(room)}. Choose another class teacher first.`, 'has_class');
  // Their subjects go back to the class teacher.
  await ClassRoom.updateMany({ 'subjects.teacher': teacher._id }, { $unset: { 'subjects.$[own].teacher': 1 } }, { arrayFilters: [{ 'own.teacher': teacher._id }] });
  await User.deleteOne({ _id: teacher._id });
  if (teacher.school) await noteChange(req, teacher.school, `Removed teacher ${teacher.name}`);
  res.json({ ok: true });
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
  await noteChange(req, school, `Added class ${className(room)} with ${teacher.name}`);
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
      email: `${school.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}${LOGIN_DOMAIN}`,
    });
    login.set({ passwordHash: await newPassword(password), mustChangePassword: true });
    await login.save();
    await noteChange(req, school, 'Made a new password for the school admin login');
    logins.push({ school: school.name, code: school.code, email: login.email, password });
  }
  res.status(201).json(logins);
});

/** For a teacher who forgot theirs. It also signs them out everywhere. */
admin.put('/teachers/:id/password', async (req, res) => {
  const teacher = await ownTeacher(req, req.params.id);
  const password = handoutPassword();
  teacher.set({ passwordHash: await newPassword(password), mustChangePassword: true });
  await teacher.save();
  if (teacher.school) await noteChange(req, teacher.school, `Made a new password for ${teacher.name}`);
  res.json({ name: teacher.name, email: teacher.email, password });
});

admin.put('/classes/:id', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const before = className(room);
  room.set({ grade: str(req.body.grade, 'Class', { max: 20 }), section: str(req.body.section, 'Section', { max: 10 }).toUpperCase() });
  await room.save();
  if (before !== className(room)) await noteChange(req, room.school, `Renamed class ${before} to ${className(room)}`);
  res.json({ ok: true });
});

admin.delete('/classes/:id', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  if (await Student.exists({ classroom: room._id })) throw bad('This class has students, so it cannot be deleted', 'has_students');
  const homework = await Homework.distinct('_id', { classroom: room._id });
  await SignOff.deleteMany({ homework: { $in: homework } });
  await Promise.all([Homework, HomeworkFile, PagePhoto, LuckyCheck, Notice].map((m) => m.deleteMany({ classroom: room._id })));
  await ClassRoom.deleteOne({ _id: room._id });
  await noteChange(req, room.school, `Deleted the empty class ${className(room)}`);
  res.json({ ok: true });
});

/** Subjects without a teacher belong to the class teacher. */
admin.put('/classes/:id/subjects', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { subjects } = req.body;
  if (!Array.isArray(subjects) || subjects.length > 20) throw bad('Subjects are missing');
  const rows = subjects.map((s) => {
    if (!isObject(s)) throw bad('Subjects are not valid');
    return { name: str(s.name, 'Subject', { max: 40 }), teacher: s.teacherId ? id(s.teacherId, 'teacher') : undefined };
  });
  if (new Set(rows.map((r) => r.name.toLowerCase())).size !== rows.length) throw bad('A subject is in the list twice');
  const wanted = [...new Set(rows.map((r) => r.teacher).filter(Boolean))];
  if (await User.countDocuments({ _id: { $in: wanted }, school: room.school._id, role: 'teacher' }) !== wanted.length) throw bad('Choose teachers from this school');
  await ClassRoom.updateOne({ _id: room._id }, { $set: { subjects: rows } });
  await noteChange(req, room.school, `Changed the subject teachers of ${className(room)}`);
  res.json({ ok: true });
});

admin.put('/classes/:id/teacher', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const teacher = await User.findOne({ _id: id(req.body.teacherId, 'teacher'), school: room.school._id, role: 'teacher' });
  if (!teacher) throw bad('Choose a teacher from this school');
  room.teacher = teacher._id;
  await room.save();
  await noteChange(req, room.school, `Made ${teacher.name} the class teacher of ${className(room)}`);
  res.json({ ok: true });
});

/* What needs the school's attention. Numbers per class only: names and notes stay with the class teacher. */

const STALE_DAYS = 7;

/** Counts of every child's homework per class for due days from..to. */
async function classResults(rooms, from, to) {
  const ids = rooms.map((r) => r._id);
  const [students, homework] = await Promise.all([
    Student.find({ classroom: { $in: ids } }).select('classroom joinedOn').lean(),
    Homework.find({ classroom: { $in: ids }, dueOn: { $gte: from, $lte: to } }).select('classroom dueOn minutes').lean(),
  ]);
  const closed = homework.filter((h) => !isOpen(h.dueOn));
  const signOffs = await SignOff.find({ homework: { $in: closed.map((h) => h._id) } }).select('homework student answer reason explainedAt teacherMark').lean();
  const work = new Map(closed.map((h) => [String(h._id), h]));
  const childOf = new Map(students.map((s) => [String(s._id), s]));
  /** Homework this child was expected to do: given in their class, since they came. */
  const theirs = (h, s) => Boolean(s) && h.classroom.equals(s.classroom) && !beforeJoining(h, s);
  const result = new Map(ids.map((x) => [String(x), { students: 0, homework: 0, expected: 0, minutes: 0, last: null, done: 0, not_done: 0, excused: 0, unsigned: 0, signed: 0, checked: 0, doubts: 0, waitingDoubts: 0 }]));
  for (const s of students) {
    const r = result.get(String(s.classroom));
    r.students += 1;
    r.expected += closed.filter((h) => theirs(h, s)).length;
  }
  for (const h of closed) {
    const r = result.get(String(h.classroom));
    r.homework += 1;
    r.minutes += h.minutes ?? 0;
    if (!r.last || h.dueOn > r.last) r.last = h.dueOn;
  }
  for (const s of signOffs) {
    const h = work.get(String(s.homework));
    if (!theirs(h, childOf.get(String(s.student)))) continue;
    const r = result.get(String(h.classroom));
    const status = statusOf(s);
    if (status !== 'unsigned') r[status] += 1;
    if (s.answer) r.signed += 1;
    if (s.teacherMark) r.checked += 1;
    if (s.reason === 'not_understood') { r.doubts += 1; if (!s.explainedAt) r.waitingDoubts += 1; }
  }
  for (const r of result.values()) r.unsigned = Math.max(0, r.expected - r.done - r.not_done - r.excused);
  return result;
}

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);
/** Done, out of the work whose result is known. */
const doneRate = (r) => percent(r.done, r.done + r.not_done);

async function supportNumbers(rooms) {
  const open = await SupportCase.find({ classroom: { $in: rooms.map((r) => r._id) }, outcome: null }).select('classroom lastStepAt').lean();
  const stale = new Date(clock.now() - STALE_DAYS * 86400000);
  return (roomId) => {
    const own = open.filter((c) => c.classroom.equals(roomId));
    return { open: own.length, stale: own.filter((c) => c.lastStepAt < stale).length };
  };
}

admin.get('/schools/:id/today', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const rooms = await ClassRoom.find({ school: school._id }).sort('grade section').populate('teacher', 'name');
  const now = today();
  const nextDue = nextSchoolDay(now, (school.holidays ?? []).map((h) => h.day));
  const [week, ready, support, numbers, loads] = await Promise.all([
    classResults(rooms, addDays(now, -6), now), Homework.distinct('classroom', { classroom: { $in: rooms.map((r) => r._id) }, dueOn: nextDue }),
    supportNumbers(rooms), classNumbers(rooms), Promise.all(rooms.map((r) => weekLoad(r, nextDue))),
  ]);
  res.json({
    today: now, nextDue,
    classes: rooms.map((r, i) => {
      const w = week.get(r.id);
      return {
        id: r.id, name: className(r), teacher: r.teacher?.name ?? null, students: w.students, registered: numbers.get(r.id).registered,
        ready: r.freeDays.includes(nextDue) || ready.some((x) => x.equals(r._id)), lastGiven: numbers.get(r.id).last,
        done: doneRate(w), signed: percent(w.signed, w.expected), checked: percent(w.checked, w.expected),
        waitingDoubts: w.waitingDoubts, load: loads[i], support: support(r._id),
      };
    }),
  });
});

admin.get('/schools/:id/report', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const month = req.query.month ?? today().slice(0, 7);
  const from = `${month}-01`;
  if (typeof month !== 'string' || !isDay(from)) throw bad('Month is not valid');
  const to = addDays(addDays(from, 31).slice(0, 8) + '01', -1);
  const rooms = await ClassRoom.find({ school: school._id }).sort('grade section').populate('teacher', 'name');
  const [result, closed] = await Promise.all([
    classResults(rooms, from, to),
    SupportCase.find({ classroom: { $in: rooms.map((r) => r._id) }, openedAt: { $lte: new Date(`${to}T23:59:59+05:30`) }, $or: [{ closedAt: null }, { closedAt: { $gte: new Date(`${from}T00:00:00+05:30`) } }] }).select('classroom outcome').lean(),
  ]);
  res.json({
    school: school.name, month, from, to,
    classes: rooms.map((r) => {
      const n = result.get(r.id);
      const cases = closed.filter((c) => c.classroom.equals(r._id));
      return {
        id: r.id, name: className(r), teacher: r.teacher?.name ?? null, students: n.students, homework: n.homework,
        done: doneRate(n), signed: percent(n.signed, n.expected), checked: percent(n.checked, n.expected),
        doubts: n.doubts, support: cases.length, better: cases.filter((c) => c.outcome === 'better').length,
      };
    }),
  });
});

admin.get('/schools/:id/changes', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  const rows = await Change.find({ school: school._id }).sort('-at').limit(100).lean();
  res.json(rows.map((c) => ({ id: c._id, by: c.by, role: c.role, what: c.what, at: c.at })));
});

admin.get('/schools/:id/access', async (req, res) => {
  const school = await ownSchool(req, req.params.id);
  res.json(accessView(await Access.find({ school: school._id }).sort('-at').limit(100).lean()));
});
