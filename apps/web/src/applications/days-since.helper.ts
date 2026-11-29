/**
 * Milliseconds of a day
 *
 * @type {number}
 */
const DAY_MS = 86_400_000;

/**
 * The local midnight of a day `YYYY-MM-DD`
 *
 * @param {string} day
 *
 * @returns {Date}
 */
export function dayStart(day: string): Date {
  return new Date(`${day}T00:00:00`);
}

/**
 * Whole days from a day `YYYY-MM-DD` to now, by local midnights; never below zero
 *
 * @param {string} day
 * @param {Date} now
 *
 * @returns {number}
 */
export function daysSince(day: string, now: Date): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  return Math.max(0, Math.round((today.getTime() - dayStart(day).getTime()) / DAY_MS));
}
