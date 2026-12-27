import { Homework, SignOff, Student } from './models.js';
import { addDays, isOpen, today, weekStart } from './dates.js';

/** The teacher's mark always wins; otherwise the parent's answer counts. */
export function statusOf(signOff) {
  // A child who was not in school is never counted as someone who did not do the work.
  if (['excused', 'absent'].includes(signOff?.teacherMark)) return 'excused';
  if (signOff?.teacherMark) return signOff.teacherMark === 'verified' ? 'done' : 'not_done';
  if (!signOff?.answer) return 'unsigned';
  return signOff.answer === 'not_done' ? 'not_done' : 'done';
}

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
  return { students, homework, signOff, status: (h, s) => statusOf(signOff(h, s)) };
}

export const lastDueDay = async (classId, upTo = today()) =>
  (await Homework.findOne({ classroom: classId, dueOn: { $lte: upTo } }).sort('-dueOn').lean())?.dueOn ?? null;

export async function weekGoal(room, day) {
  const { students, homework, status } = await classRecord(room._id, weekStart(day), day);
  let done = 0;
  let total = 0;
  for (const h of homework) {
    if (isOpen(h.dueOn)) continue;
    for (const s of students) {
      const st = status(h, s);
      if (st === 'excused') continue;
      total += 1;
      if (st === 'done') done += 1;
    }
  }
  const percent = total ? Math.round((done / total) * 100) : 0;
  return { target: room.goal.target, reward: room.goal.reward, percent, reached: total > 0 && percent >= room.goal.target };
}

/** For the teacher only: children who missed three or more days in the last seven. */
export async function missedAlerts(classId) {
  const now = today();
  const { students, homework, status } = await classRecord(classId, addDays(now, -6), now);
  const closed = homework.filter((h) => !isOpen(h.dueOn));
  const days = [...new Set(closed.map((h) => h.dueOn))];
  return students
    .map((s) => ({
      student: { id: s._id, name: s.name, rollNo: s.rollNo },
      missed: days.filter((d) =>
        ['not_done', 'unsigned'].includes(dayStatus(closed.filter((h) => h.dueOn === d).map((h) => status(h, s))))).length,
    }))
    .filter((a) => a.missed >= 3)
    .sort((a, b) => b.missed - a.missed);
}

export const className = (room) => `${room.grade}-${room.section}`;
