import { Homework, SignOff } from './models.js';

const newest = (a, b) => b.dueOn.localeCompare(a.dueOn) || b.count - a.count;

/** Homework that children did not understand, for due days from..to. */
export async function doubtsOf(classId, from, to) {
  const homework = await Homework.find({ classroom: classId, dueOn: { $gte: from, $lte: to } }).lean();
  const stuck = await SignOff.find({ homework: { $in: homework.map((h) => h._id) }, reason: 'not_understood' }).populate('student', 'name rollNo').lean();
  return homework.map((h) => {
    const own = stuck.filter((s) => s.homework.equals(h._id) && s.student);
    const waiting = own.filter((s) => !s.explainedAt);
    return {
      id: h._id, subject: h.subject, title: h.title, dueOn: h.dueOn, by: h.by, count: own.length,
      explained: own.length > 0 && !waiting.length,
      questions: questionNumbers(own.map((s) => s.stuck)),
      children: own.map((s) => ({ id: s.student._id, name: s.student.name, rollNo: s.student.rollNo, stuck: s.stuck ?? '' })),
    };
  }).filter((d) => d.count).sort(newest);
}

/** "Q3 and 4b" gives [3, 4], the numbers most children wrote first. */
export function questionNumbers(texts) {
  const count = new Map();
  for (const text of texts) {
    const numbers = new Set((text ?? '').match(/\p{Nd}{1,3}/gu)?.map((n) => Number(n.replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966))).filter((n) => n > 0) ?? []);
    for (const n of numbers) count.set(n, (count.get(n) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4).map(([n]) => n);
}
