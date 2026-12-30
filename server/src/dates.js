import { config } from './config.js';

// School days are plain YYYY-MM-DD strings in India time (UTC+05:30, no daylight saving).
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export const clock = { now: () => new Date() };

const ist = () => new Date(clock.now().getTime() + IST_OFFSET_MS).toISOString();

export const today = () => ist().slice(0, 10);

export const istTime = () => ist().slice(11, 16); // HH:MM

export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday

export const isSunday = (day) => weekday(day) === 0;
export const isSaturday = (day) => weekday(day) === 6;

/** The next day that is neither a Sunday nor one of these holidays. */
export function nextSchoolDay(day, holidays = []) {
  let next = addDays(day, 1);
  while (isSunday(next) || holidays.includes(next)) next = addDays(next, 1);
  return next;
}

export const weekStart = (day) => addDays(day, -((weekday(day) + 6) % 7)); // Monday

/** First and last day of a month written as YYYY-MM, or null if it is not one. */
export function monthDays(month) {
  const from = `${month}-01`;
  return typeof month === 'string' && isDay(from) ? { from, to: addDays(`${addDays(from, 31).slice(0, 8)}01`, -1) } : null;
}

export const closesAt = (dueOn) => new Date(`${dueOn}T${config.cutoff}:00+05:30`);

export const isOpen = (dueOn) => clock.now() < closesAt(dueOn);

export const isDay = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
