import { Homework, SignOff, Student } from './models.js';
import { addDays, isOpen, today, weekStart } from './dates.js';

/** The teacher's mark always wins; otherwise the parent's answer counts. */
export function statusOf(signOff) {
  // A child who was not in school is never counted as someone who did not do the work.
  if (['excused', 'absent'].includes(signOff?.teacherMark)) return 'excused';
  if (signOff?.teacherMark) return signOff.teacherMark === 'verified' ? 'done' : 'not_done';
  if (!signOff?.answer) return 'unsigned';
  // The same goes for a child the parent says was ill. The teacher sees the reason and can still mark it.
  if (signOff.answer === 'not_done' && signOff.reason === 'ill') return 'excused';
  return signOff.answer === 'not_done' ? 'not_done' : 'done';
}

/** Homework from before the child came to this class. */
export const beforeJoining = (homework, student) => Boolean(student.joinedOn) && homework.dueOn <= student.joinedOn;

/** One status for a child's whole day: the least finished subject decides. */
export function dayStatus(statuses) {
  if (statuses.includes('not_done')) return 'not_done';
  if (statuses.includes('unsigned')) return 'unsigned';
  return statuses.includes('done') ? 'done' : 'excused';
}

const key = (homeworkId, studentId) => `${homeworkId}:${studentId}`;

/** Students, homework and statuses of a class for a range of due dates. */
export async function classRecord(classId, from, to) {
  const [students, homework] = await Promise.all([
    Student.find({ classroom: classId }).sort('rollNo').lean(),
    Homework.find({ classroom: classId, dueOn: { $gte: from, $lte: to } }).sort('dueOn createdAt').lean(),
  ]);
  const signOffs = await SignOff.find({ homework: { $in: homework.map((h) => h._id) } }).lean();
  const byKey = new Map(signOffs.map((s) => [key(s.homework, s.student), s]));
  const signOff = (h, s) => byKey.get(key(h._id, s._id));
  const status = (h, s) => (beforeJoining(h, s) && !signOff(h, s) ? 'excused' : statusOf(signOff(h, s)));
  return { students, homework, signOff, status };
}

export const lastDueDay = async (classId, upTo = today()) =>
  (await Homework.findOne({ classroom: classId, dueOn: { $lte: upTo } }).sort('-dueOn').lean())?.dueOn ?? null;

export async function weekGoal(room, day) {
  const { students, homework, status } = await classRecord(room._id, weekStart(day), day);
  let done = 0;
  let known = 0;
  let total = 0;
  for (const h of homework) {
    if (isOpen(h.dueOn)) continue;
    for (const s of students) {
      const st = status(h, s);
      if (st === 'excused') continue;
      total += 1;
      // A missing sign says nothing about the work, so it never pulls the class down.
      if (st === 'unsigned') continue;
      known += 1;
      if (st === 'done') done += 1;
    }
  }
  const percent = known ? Math.round((done / known) * 100) : 0;
  // A few signs are not the whole class: the reward waits until at least half of the results are in.
  const waiting = known * 2 < total;
  return { target: room.goal.target, reward: room.goal.reward, percent, waiting, reached: known > 0 && !waiting && percent >= room.goal.target };
}

const MANY_DAYS = 3;

/** For the teacher only: children with three or more days not done in the last seven, and, apart from them, homes that did not sign. */
export async function missedAlerts(classId) {
  const now = today();
  const { students, homework, status } = await classRecord(classId, addDays(now, -6), now);
  const closed = homework.filter((h) => !isOpen(h.dueOn));
  const days = [...new Set(closed.map((h) => h.dueOn))];
  const rows = students.map((s) => {
    const own = days.map((d) => dayStatus(closed.filter((h) => h.dueOn === d).map((h) => status(h, s))));
    const count = (wanted) => own.filter((x) => x === wanted).length;
    return { student: { id: s._id, name: s.name, rollNo: s.rollNo }, missed: count('not_done'), unsigned: count('unsigned') };
  });
  const most = (key) => rows.filter((r) => r[key] >= MANY_DAYS).sort((a, b) => b[key] - a[key]).map((r) => ({ student: r.student, [key]: r[key] }));
  return { missed: most('missed'), unsigned: most('unsigned') };
}

export const className = (room) => `${room.grade}-${room.section}`;
