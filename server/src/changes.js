import { Change } from './models.js';

/** Writes one line in the school's list of changes. A failed line never stops the work itself. */
export async function noteChange(req, school, what) {
  try {
    await Change.create({ school: school._id ?? school, by: req.user.name, role: req.user.role, what: what.slice(0, 200), at: new Date() });
  } catch (err) {
    console.error('Change not noted:', err.name);
  }
}
