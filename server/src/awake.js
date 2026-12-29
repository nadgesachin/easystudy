import { config } from './config.js';
import { istTime } from './dates.js';

const EVERY_MS = 10 * 60 * 1000; // Render's free plan sleeps after 15 minutes without a visit

/** Is this one of the hours the portal should answer at once? */
export const awakeHours = (time = istTime()) => time >= config.awake.from && time < config.awake.to;

/**
 * A visit to its own public address, so a free host that sleeps when nobody comes stays on through the school day and
 * the evening reminder. It cannot wake itself: the first visitor of the day, or the timer in .github, does that.
 */
export async function visitSelf(get = fetch) {
  if (!config.awake.url || !awakeHours()) return false;
  try {
    await get(`${config.awake.url}/api/health`, { signal: AbortSignal.timeout(30000) });
    return true;
  } catch (err) {
    console.error('Could not visit the own address:', err.name);
    return false;
  }
}

export function stayAwake() {
  if (config.awake.url) setInterval(() => visitSelf(), EVERY_MS).unref();
}
