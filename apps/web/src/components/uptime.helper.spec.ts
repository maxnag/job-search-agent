import { describe, expect, it } from 'vitest';

import { formatUptime } from './uptime.helper';

describe('formatUptime', () => {
  it.each([
    [0, '<1m'],
    [59, '<1m'],
    [60, '1m'],
    [2700, '45m'],
    [3600, '1h 0m'],
    [3900, '1h 5m'],
    [86400, '1d 0h 0m'],
    [177600, '2d 1h 20m']
  ])('shows %i seconds as %s', (seconds, text) => {
    expect(formatUptime(seconds)).toBe(text);
  });
});
