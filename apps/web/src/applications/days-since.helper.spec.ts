import { describe, expect, it } from 'vitest';

import { dayStart, daysSince } from './days-since.helper';

describe('dayStart', () => {
  it('reads a day as its local midnight', () => {
    expect(dayStart('2026-11-25')).toEqual(new Date(2026, 10, 25));
  });
});

describe('daysSince', () => {
  it('counts whole local days, whatever the hour of now', () => {
    expect(daysSince('2026-11-25', new Date(2026, 10, 29, 0, 1))).toBe(4);
    expect(daysSince('2026-11-25', new Date(2026, 10, 29, 23, 59))).toBe(4);
  });

  it('gives 0 for today', () => {
    expect(daysSince('2026-11-29', new Date(2026, 10, 29, 12))).toBe(0);
  });

  it('never goes below 0 for a day ahead of the clock', () => {
    expect(daysSince('2026-11-30', new Date(2026, 10, 29, 12))).toBe(0);
  });

  it('counts across a month and a change of clocks', () => {
    expect(daysSince('2026-10-20', new Date(2026, 10, 2, 12))).toBe(13);
  });
});
