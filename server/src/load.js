import { Homework } from './models.js';
import { addDays, weekStart } from './dates.js';

const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };

/** Minutes of homework a week from India's School Bag Policy 2020. null when the class name is not a number. */
export function weekLimit(grade) {
  const n = ROMAN[grade.trim().toUpperCase()] ?? Number(grade.match(/\d+/)?.[0] ?? NaN);
  if (!(n >= 1 && n <= 12)) return null;
  if (n <= 2) return 0;
  if (n <= 5) return 120;
  return n <= 8 ? 360 : 720;
}

/** Homework minutes given to a class for the week of this day, by due date. */
export async function weekLoad(room, day) {
  const from = weekStart(day);
  const homework = await Homework.find({ classroom: room._id, dueOn: { $gte: from, $lte: addDays(from, 6) } }).select('minutes').lean();
  return {
    from, limit: weekLimit(room.grade), minutes: homework.reduce((n, h) => n + (h.minutes ?? 0), 0),
    unknown: homework.filter((h) => !h.minutes).length,
  };
}
