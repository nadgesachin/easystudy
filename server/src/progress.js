import { Homework, SignOff } from './models.js';
import { addDays, isOpen, today, weekStart } from './dates.js';
import { dayStatus, statusOf } from './status.js';

const WEEKS = 5;

/** A child's own story. Teacher and parent get the same numbers, and it never mentions another child. */
export async function childProgress(student) {
  const now = today();
  const from = addDays(weekStart(now), -7 * (WEEKS - 1));
  const homework = (await Homework.find({ classroom: student.classroom._id ?? student.classroom, dueOn: { $gte: from, $lte: now } }).sort('dueOn createdAt').lean())
    .filter((h) => !isOpen(h.dueOn));
  const signOffs = await SignOff.find({ student: student._id, homework: { $in: homework.map((h) => h._id) } }).lean();
  const signOff = new Map(signOffs.map((s) => [String(s.homework), s]));
  const byDay = new Map();
  const subjects = new Map();
  const total = { done: 0, not_done: 0, unsigned: 0, excused: 0, self: 0, helped: 0 };
  const stuck = [];
  for (const h of homework) {
    const so = signOff.get(String(h._id));
    const status = statusOf(so);
    byDay.set(h.dueOn, [...(byDay.get(h.dueOn) ?? []), { status, absent: so?.teacherMark === 'absent' }]);
    const subject = subjects.get(h.subject) ?? { subject: h.subject, done: 0, total: 0 };
    // An excused child or a missing sign says nothing about the work, so neither lowers the number.
    if (status === 'done' || status === 'not_done') { subject.total += 1; if (status === 'done') subject.done += 1; }
    subjects.set(h.subject, subject);
    total[status] += 1;
    if (status === 'done' && ['self', 'helped'].includes(so.answer)) total[so.answer] += 1;
    if (so?.reason === 'not_understood') stuck.push({ id: h._id, subject: h.subject, title: h.title, dueOn: h.dueOn, stuck: so.stuck ?? '', explained: Boolean(so.explainedAt) });
  }
  const days = [...byDay].map(([dueOn, items]) => ({ dueOn, status: items.every((i) => i.absent) ? 'absent' : dayStatus(items.map((i) => i.status)) }));
  let streak = 0;
  for (const d of [...days].reverse()) {
    if (d.status === 'not_done') break;
    if (d.status === 'done') streak += 1;
  }
  const inWeek = (monday) => days.filter((d) => d.dueOn >= monday && d.dueOn <= addDays(monday, 6));
  const thisWeek = inWeek(weekStart(now));
  return {
    today: now, from, days, streak, stars: days.filter((d) => d.status === 'done').length, total,
    week: { from: weekStart(now), done: thisWeek.filter((d) => d.status === 'done').length, days: thisWeek.filter((d) => d.status !== 'excused' && d.status !== 'absent').length },
    subjects: [...subjects.values()].sort((a, b) => a.subject.localeCompare(b.subject)), stuck: stuck.reverse(),
  };
}
