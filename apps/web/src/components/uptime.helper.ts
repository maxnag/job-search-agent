/**
 * Seconds in a minute, an hour and a day
 *
 * @type {Readonly<{ minute: number, hour: number, day: number }>}
 */
const SECONDS = { minute: 60, hour: 3600, day: 86400 } as const;

/**
 * Uptime as days, hours and minutes — `2d 1h 20m`; parts above the first non-zero one are left out (`1h 5m`, `45m`),
 * less than a minute is `<1m`
 *
 * @param {number} seconds
 *
 * @returns {string}
 */
export function formatUptime(seconds: number): string {
  if (seconds < SECONDS.minute) {
    return '<1m';
  }

  const parts = [
    { value: Math.floor(seconds / SECONDS.day), unit: 'd' },
    { value: Math.floor((seconds % SECONDS.day) / SECONDS.hour), unit: 'h' },
    { value: Math.floor((seconds % SECONDS.hour) / SECONDS.minute), unit: 'm' }
  ];
  const first = parts.findIndex(part => part.value > 0);

  return parts
    .slice(first)
    .map(part => `${part.value}${part.unit}`)
    .join(' ');
}
