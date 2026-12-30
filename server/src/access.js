import { Access } from './models.js';
import { clock, today } from './dates.js';

const QUIET_MS = 10 * 60 * 1000;
const noted = new Map();

/** Writes down that this person signed in or opened something. A failed line never stops the work itself. */
export async function noteAccess(user, what, school = user.school) {
  const place = school?._id ?? school ?? null;
  const day = today();
  const now = clock.now();
  const key = `${user.id} ${place} ${day} ${what}`;
  // Pages ask again every few seconds. Sign-ins are always counted.
  const quiet = what.startsWith('Opened');
  if (quiet && now - (noted.get(key) ?? 0) < QUIET_MS) return;
  if (noted.size > 5000) noted.clear();
  if (quiet) noted.set(key, now);
  try {
    await Access.updateOne(
      { user: user._id, school: place, what, day },
      { $set: { at: now, by: user.name, role: user.role }, $inc: { times: 1 } },
      { upsert: true },
    );
  } catch (err) {
    console.error('Access not noted:', err.name);
  }
}

export const accessView = (rows) => rows.map((a) => ({ id: a._id, by: a.by, role: a.role, what: a.what, times: a.times, at: a.at }));
