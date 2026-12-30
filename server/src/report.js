import { isOpen } from './dates.js';
import { beforeJoining, classRecord, dayStatus } from './status.js';

/** How one child's day goes into the register. Null: there was nothing to do for this child. */
function dayOf(items) {
  if (!items.length) return null;
  const status = dayStatus(items.map((i) => i.status));
  if (status !== 'excused') return status;
  if (items.some((i) => i.signOff?.teacherMark === 'absent')) return 'absent';
  return items.some((i) => !i.signOff?.teacherMark && i.signOff?.reason === 'ill') ? 'ill' : 'excused';
}

/** Every child and every homework day of the month. Days that parents can still sign are left out. */
export async function monthReport(classId, { from, to }) {
  const record = await classRecord(classId, from, to);
  const homework = record.homework.filter((h) => !isOpen(h.dueOn));
  const days = [...new Set(homework.map((h) => h.dueOn))];
  const subjects = new Map();
  const students = record.students.map((s) => {
    const own = homework.filter((h) => record.signOff(h, s) || !beforeJoining(h, s))
      .map((h) => ({ h, signOff: record.signOff(h, s), status: record.status(h, s) }));
    let stuck = 0;
    for (const { h, signOff, status } of own) {
      const subject = subjects.get(h.subject) ?? { subject: h.subject, done: 0, known: 0, stuck: 0 };
      // A missing sign or an excused child says nothing about the work.
      if (status === 'done' || status === 'not_done') { subject.known += 1; if (status === 'done') subject.done += 1; }
      if (signOff?.reason === 'not_understood') { subject.stuck += 1; stuck += 1; }
      subjects.set(h.subject, subject);
    }
    const row = days.map((d) => dayOf(own.filter((i) => i.h.dueOn === d)));
    const count = (...wanted) => row.filter((r) => wanted.includes(r)).length;
    return {
      id: s._id, name: s.name, rollNo: s.rollNo, days: row, stuck,
      done: count('done'), notDone: count('not_done'), unsigned: count('unsigned'), away: count('absent', 'ill', 'excused'),
    };
  });
  return {
    days, students,
    homework: homework.length,
    subjects: [...subjects.values()].map(({ known, done, ...s }) => ({ ...s, done: known ? Math.round((done / known) * 100) : null })).sort((a, b) => a.subject.localeCompare(b.subject)),
  };
}
