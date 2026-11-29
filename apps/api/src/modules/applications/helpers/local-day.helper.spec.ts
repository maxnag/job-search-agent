import { afterEach, describe, expect, it, vi } from 'vitest';

import { localDay } from './local-day.helper.js';

describe('localDay', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the day of the machine as YYYY-MM-DD, month and day with two digits', () => {
    expect(localDay(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
    expect(localDay(new Date(2026, 11, 31, 12))).toBe('2026-12-31');
  });

  it('keeps the local day at the edges of it, never the day in UTC', () => {
    expect(localDay(new Date(2026, 10, 29, 0, 0, 1))).toBe('2026-11-29');
    expect(localDay(new Date(2026, 10, 29, 23, 59, 59))).toBe('2026-11-29');
  });

  it('takes today when no moment is given', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 9));

    expect(localDay()).toBe('2026-11-29');
  });
});
