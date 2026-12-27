import { Router } from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { config } from '../config.js';
import { ClassRoom, Homework, HomeworkFile, LuckyCheck, MARKS, Parent, RELATIONS, SignOff, Student } from '../models.js';
import { bad, HttpError, id, isObject, need, notFound, ownClass, str } from '../http.js';
import { addDays, closesAt, isDay, isOpen, nextSchoolDay, today } from '../dates.js';
import { chatOn } from '../bot.js';
import { classRecord, className, dayStatus, lastDueDay, missedAlerts, statusOf, weekGoal } from '../status.js';

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export const classes = Router();
classes.use(need('teacher', 'admin'));

const LUCKY_COUNT = 3;
const FILE_TYPES = {
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

const person = (s) => ({ id: s._id, name: s.name, rollNo: s.rollNo });

async function ownHomework(req, homeworkId) {
  const homework = await Homework.findById(id(homeworkId));
  if (!homework) throw notFound('Homework not found');
  await ownClass(req, homework.classroom);
  return homework;
}

classes.get('/classes', async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { teacher: req.user._id };
  const rooms = await ClassRoom.find(filter).sort('grade section').populate('school', 'name');
  res.json(rooms.map((r) => ({ id: r.id, name: className(r), school: r.school.name })));
});

classes.get('/classes/:id', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const [goal, alerts] = await Promise.all([weekGoal(room, today()), missedAlerts(room._id)]);
  res.json({
    id: room.id, name: className(room), school: room.school.name,
    today: today(), nextDue: nextSchoolDay(today()), cutoff: config.cutoff,
    goal, activities: room.activities, alerts,
  });
});

classes.put('/classes/:id/settings', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const target = Number(req.body.target);
  if (!Number.isInteger(target) || target < 1 || target > 100) throw bad('Goal must be from 1 to 100');
  if (!Array.isArray(req.body.activities)) throw bad('Activities are missing');
  const activities = req.body.activities.map((a) => str(a, 'Activity', { max: 120 })).slice(0, 20);
  if (!activities.length) throw bad('Keep at least one activity');
  room.goal = { target, reward: str(req.body.reward, 'Reward', { max: 120 }) };
  room.activities = activities;
  await room.save();
  res.json({ ok: true });
});

/* Students and parents */

classes.get('/classes/:id/students', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const students = await Student.find({ classroom: room._id }).sort('rollNo').lean();
  const parents = await Parent.find({ students: { $in: students.map((s) => s._id) } }).lean();
  res.json(students.map((s) => ({
    ...person(s),
    parents: parents.filter((p) => p.students.some((x) => x.equals(s._id))).map((p) => ({
      id: p._id, name: p.name, relation: p.relation, registered: p.passkeys.length > 0,
    })),
  })));
});

classes.post('/classes/:id/students', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const student = await Student.create({
    classroom: room._id, name: str(req.body.name, 'Name', { max: 80 }), rollNo: Number(req.body.rollNo),
  });
  res.status(201).json({ id: student.id });
});

const MAX_ROWS = 150;

/** A whole class at once. Sending the same list again adds only what is new. */
classes.post('/classes/:id/students/import', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { students } = req.body;
  if (!Array.isArray(students) || !students.length) throw bad('The list is empty');
  if (students.length > MAX_ROWS) throw bad(`Add at most ${MAX_ROWS} students at a time`);
  const rows = students.map((s) => {
    if (!isObject(s) || !Number.isInteger(s.rollNo) || s.rollNo < 1 || s.rollNo > 999) throw bad('Roll numbers must be from 1 to 999');
    return {
      rollNo: s.rollNo,
      name: str(s.name, 'Name', { max: 80 }),
      parents: (Array.isArray(s.parents) ? s.parents : []).slice(0, 6).map((p) => {
        if (!isObject(p) || !RELATIONS.includes(p.relation)) throw bad('Relation is not valid');
        return { relation: p.relation, name: str(p.name, 'Name', { max: 80 }) };
      }),
    };
  });
  if (new Set(rows.map((r) => r.rollNo)).size !== rows.length) throw bad('A roll number is in the list twice');

  const byRoll = new Map((await Student.find({ classroom: room._id }).lean()).map((s) => [s.rollNo, s]));
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const taken = rows.filter((r) => byRoll.has(r.rollNo) && !same(byRoll.get(r.rollNo).name, r.name));
  // Nothing is saved, so a wrong list can never mix two children.
  if (taken.length) {
    throw new HttpError(409, 'roll_taken', `Nothing was saved. These roll numbers already belong to another child: ${taken.map((r) => r.rollNo).join(', ')}`);
  }
  const created = await Student.create(rows.filter((r) => !byRoll.has(r.rollNo)).map((r) => ({ classroom: room._id, name: r.name, rollNo: r.rollNo })), { ordered: true }) ?? [];
  for (const s of created) byRoll.set(s.rollNo, s);
  const ids = rows.map((r) => byRoll.get(r.rollNo)._id);
  const known = await Parent.find({ students: { $in: ids } }).select('name relation students').lean();
  const newParents = rows.flatMap((r) => {
    const student = byRoll.get(r.rollNo)._id;
    return r.parents
      .filter((p) => !known.some((k) => k.relation === p.relation && same(k.name, p.name) && k.students.some((x) => x.equals(student))))
      .map((p) => ({ ...p, students: [student] }));
  });
  await Parent.insertMany(newParents);
  res.status(201).json({ students: created.length, parents: newParents.length });
});

async function ownStudent(req, studentId) {
  const student = await Student.findById(id(studentId));
  if (!student) throw notFound('Student not found');
  await ownClass(req, student.classroom);
  return student;
}

/** The parent, only if one of their children is in a class of this teacher. */
async function ownParent(req, parentId) {
  const parent = await Parent.findById(id(parentId)).populate('students', 'classroom');
  if (!parent) throw notFound('Parent not found');
  for (const s of parent.students) {
    const allowed = await ownClass(req, s.classroom).catch(() => null);
    if (allowed) return parent;
  }
  throw notFound('Parent not found');
}

classes.put('/students/:id', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  student.set({ name: str(req.body.name, 'Name', { max: 80 }), rollNo: Number(req.body.rollNo) });
  await student.save();
  res.json({ ok: true });
});

/** Takes the child off these parents. A parent with no child left is deleted with their phone. */
async function unlinkParents(studentId, parentId) {
  const parents = await Parent.find({ students: studentId, ...(parentId && { _id: parentId }) }).select('_id');
  const ids = parents.map((p) => p._id);
  await Parent.updateMany({ _id: { $in: ids } }, { $pull: { students: studentId } });
  await Parent.deleteMany({ _id: { $in: ids }, students: { $size: 0 } });
  return ids.length;
}

/** For a child who has left: removes everything the portal holds about them. */
classes.delete('/students/:id', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  await SignOff.deleteMany({ student: student._id });
  await LuckyCheck.updateMany({ classroom: student.classroom }, { $pull: { picks: { student: student._id } } });
  await unlinkParents(student._id);
  await Student.deleteOne({ _id: student._id });
  res.json({ ok: true });
});

classes.delete('/students/:id/parents/:parentId', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  if (!await unlinkParents(student._id, id(req.params.parentId))) throw notFound('Parent not found');
  res.json({ ok: true });
});

classes.post('/students/:id/parents', async (req, res) => {
  const student = await ownStudent(req, req.params.id);
  const parent = await Parent.create({
    name: str(req.body.name, 'Name', { max: 80 }), relation: str(req.body.relation, 'Relation'), students: [student._id],
  });
  res.status(201).json({ id: parent.id });
});

classes.post('/parents/:id/invite', async (req, res) => {
  const parent = await ownParent(req, req.params.id);
  if (parent.passkeys.length) throw bad('Already registered. Remove the old phone first.', 'already_registered');
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + config.inviteDays * 86400000);
  await Parent.updateOne({ _id: parent._id }, { $set: { invite: { tokenHash: hashToken(token), expiresAt } } });
  const url = `${config.origin}/join/${token}`;
  res.json({ url, qr: await QRCode.toDataURL(url, { width: 480, margin: 1 }), expiresAt });
});

classes.delete('/parents/:id/passkeys', async (req, res) => {
  const parent = await ownParent(req, req.params.id);
  await Parent.updateOne({ _id: parent._id }, { $set: { passkeys: [], push: [] } });
  res.json({ ok: true });
});

/* Homework */

classes.get('/classes/:id/homework', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const now = today();
  const { students, homework, signOff, status } = await classRecord(room._id, addDays(now, -14), addDays(now, 60));
  res.json(homework.reverse().map((h) => {
    const counts = { done: 0, not_done: 0, unsigned: 0, excused: 0 };
    let confused = 0;
    for (const s of students) {
      counts[status(h, s)] += 1;
      if (signOff(h, s)?.reason === 'not_understood') confused += 1;
    }
    return {
      id: h._id, subject: h.subject, title: h.title, assignedOn: h.assignedOn, dueOn: h.dueOn,
      open: isOpen(h.dueOn), counts, confused,
    };
  }));
});

classes.post('/classes/:id/homework', upload.single('file'), async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { dueOn } = req.body;
  if (!isDay(dueOn)) throw bad('Due date is not valid');
  if (!isOpen(dueOn)) throw bad('Due date must be a coming day');
  const fields = {
    classroom: room._id,
    subject: str(req.body.subject, 'Subject', { max: 40 }),
    title: str(req.body.title, 'Homework', { max: 140 }),
    details: str(req.body.details, 'Details', { optional: true, max: 2000 }),
    assignedOn: today(),
    dueOn,
  };
  if (req.file) {
    const looksRight = FILE_TYPES[req.file.mimetype];
    if (!looksRight?.(req.file.buffer)) throw bad('Attach a JPG, PNG or PDF file', 'file_type');
    const file = await HomeworkFile.create({
      classroom: room._id,
      name: Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 200),
      mime: req.file.mimetype,
      data: req.file.buffer,
    });
    fields.file = file._id;
  }
  const homework = await Homework.create(fields);
  res.status(201).json({ id: homework.id });
});

classes.get('/homework/:id', async (req, res) => {
  const homework = await ownHomework(req, req.params.id);
  const [students, signOffs] = await Promise.all([
    Student.find({ classroom: homework.classroom }).sort('rollNo').lean(),
    SignOff.find({ homework: homework._id }).populate('parent', 'name relation').lean(),
  ]);
  const byStudent = new Map(signOffs.map((s) => [String(s.student), s]));
  res.json({
    id: homework.id, subject: homework.subject, title: homework.title, details: homework.details,
    assignedOn: homework.assignedOn, dueOn: homework.dueOn, file: homework.file ?? null,
    open: isOpen(homework.dueOn), closesAt: closesAt(homework.dueOn),
    students: students.map((s) => {
      const so = byStudent.get(String(s._id));
      return {
        ...person(s), status: statusOf(so), answer: so?.answer ?? null, reason: so?.reason ?? null,
        via: so?.via ?? null, signedAt: so?.signedAt ?? null, mark: so?.teacherMark ?? null,
        parent: so?.parent ? { name: so.parent.name, relation: so.parent.relation } : null,
      };
    }),
  });
});

classes.delete('/homework/:id', async (req, res) => {
  const homework = await ownHomework(req, req.params.id);
  if (await SignOff.exists({ homework: homework._id })) {
    throw bad('Parents have already signed this homework, so it cannot be deleted', 'already_signed');
  }
  await Homework.deleteOne({ _id: homework._id });
  if (homework.file) await HomeworkFile.deleteOne({ _id: homework.file });
  res.json({ ok: true });
});

// mark: verified | not_done | excused | diary (signed on paper) | null (clear the teacher's mark)
classes.put('/homework/:id/marks/:studentId', async (req, res) => {
  const homework = await ownHomework(req, req.params.id);
  const student = await Student.findOne({ _id: id(req.params.studentId), classroom: homework.classroom });
  if (!student) throw notFound('Student not found');
  const { mark } = req.body;
  const target = { homework: homework._id, student: student._id };
  if (mark === 'diary') {
    const now = new Date();
    await SignOff.updateOne(target, {
      $set: { answer: 'self', via: 'diary', signedAt: now, markedAt: now },
      $unset: { teacherMark: 1, reason: 1, parent: 1, credentialId: 1 },
    }, { upsert: true });
  } else if (mark === null) {
    await SignOff.updateOne(target, { $unset: { teacherMark: 1, markedAt: 1 } });
  } else if (MARKS.includes(mark)) {
    await SignOff.updateOne(target, { $set: { teacherMark: mark, markedAt: new Date() } }, { upsert: true });
  } else {
    throw bad('Mark is not valid');
  }
  res.json({ status: statusOf(await SignOff.findOne(target).lean()) });
});

/* Class panel */

async function panelData(room, day) {
  const { students, homework, status } = await classRecord(room._id, day, day);
  const [lucky, goal] = await Promise.all([LuckyCheck.findOne({ classroom: room._id, day }).lean(), weekGoal(room, day)]);
  const results = new Map((lucky?.picks ?? []).map((p) => [String(p.student), p.result ?? null]));
  // Only name, roll number and status go to the screen the whole class can see.
  const rows = students.map((s) => ({ ...person(s), status: dayStatus(homework.map((h) => status(h, s))) }));
  return {
    day, open: isOpen(day), className: className(room), school: room.school.name, goal, activities: room.activities,
    homework: homework.map((h) => ({ id: h._id, subject: h.subject, title: h.title })),
    students: rows,
    lucky: lucky ? rows.filter((r) => results.has(String(r.id))).map((r) => ({ ...r, result: results.get(String(r.id)) })) : null,
  };
}

classes.get('/classes/:id/panel', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const asked = req.query.day;
  if (asked !== undefined && !isDay(asked)) throw bad('Day is not valid');
  const day = asked ?? (await lastDueDay(room._id));
  if (!day) return res.json({ day: null, className: className(room), school: room.school.name });
  const [before, after] = await Promise.all([
    lastDueDay(room._id, addDays(day, -1)),
    Homework.findOne({ classroom: room._id, dueOn: { $gt: day, $lte: today() } }).sort('dueOn').lean(),
  ]);
  res.json({ ...(await panelData(room, day)), previousDay: before, nextDay: after?.dueOn ?? null, chat: chatOn() });
});

classes.post('/classes/:id/lucky', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { day } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  if (isOpen(day)) throw bad('Lucky check opens after sign-off closes', 'still_open');
  const pool = (await panelData(room, day)).students.filter((s) => s.status === 'done').map((s) => s.id);
  if (!pool.length) throw bad('No one has finished homework for this day', 'no_one');
  const picks = [];
  while (picks.length < LUCKY_COUNT && pool.length) picks.push({ student: pool.splice(randomInt(pool.length), 1)[0] });
  // $setOnInsert: pressing the button again shows the same names instead of re-rolling.
  await LuckyCheck.updateOne({ classroom: room._id, day }, { $setOnInsert: { picks } }, { upsert: true });
  res.json((await panelData(room, day)).lucky);
});

classes.put('/classes/:id/lucky/:studentId', async (req, res) => {
  const room = await ownClass(req, req.params.id);
  const { day, result } = req.body;
  if (!isDay(day)) throw bad('Day is not valid');
  if (!['passed', 'failed'].includes(result)) throw bad('Result is not valid');
  const student = id(req.params.studentId);
  const updated = await LuckyCheck.updateOne(
    { classroom: room._id, day, 'picks.student': student },
    { $set: { 'picks.$.result': result } },
  );
  if (!updated.matchedCount) throw notFound('This student was not picked');
  const homework = await Homework.find({ classroom: room._id, dueOn: day }).lean();
  const mark = result === 'passed' ? 'verified' : 'not_done';
  // Leave subjects the teacher excused as they are.
  await SignOff.updateMany(
    { homework: { $in: homework.map((h) => h._id) }, student, teacherMark: { $ne: 'excused' } },
    { $set: { teacherMark: mark, markedAt: new Date() } },
  );
  res.json(await panelData(room, day));
});
