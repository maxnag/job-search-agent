/**
 * The day of a moment on the owner's machine, `YYYY-MM-DD` — the API runs there, so its local time is the owner's
 *
 * @param {Date} [moment]
 *
 * @returns {string}
 */
export function localDay(moment: Date = new Date()): string {
  const month = String(moment.getMonth() + 1).padStart(2, '0');
  const day = String(moment.getDate()).padStart(2, '0');

  return `${moment.getFullYear()}-${month}-${day}`;
}
