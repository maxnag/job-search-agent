import { describe, expect, it } from 'vitest';

import { dashboardPeriod, localHour } from './dashboard-period.helper.js';

/** 2026-12-15 10:30 local time */
const NOW = new Date(2026, 11, 15, 10, 30);

describe('localHour', () => {
  it('writes the local hour of a moment with its day', () => {
    expect(localHour(new Date(2026, 0, 5, 7, 59))).toBe('2026-01-05T07:00');
  });
});

describe('dashboardPeriod', () => {
  it('counts the last days as 24 hours each up to now, and as many before them', () => {
    const period = dashboardPeriod(7, NOW);

    expect(period.current.from).toEqual(new Date(2026, 11, 8, 10, 30));
    expect(period.current.to).toEqual(NOW);
    expect(period.previous.from).toEqual(new Date(2026, 11, 1, 10, 30));
    expect(period.previous.to).toEqual(period.current.from);
  });

  it('gives the events the local days the span touches, the two periods not sharing a day', () => {
    const period = dashboardPeriod(7, NOW);

    expect(period.current.fromDay).toBe('2026-12-08');
    expect(period.current.untilDay).toBe('2026-12-16');
    expect(period.previous.fromDay).toBe('2026-12-01');
    expect(period.previous.untilDay).toBe('2026-12-08');
  });

  it.each([
    [1, 'hour'],
    [3, 'hour'],
    [7, 'day'],
    [30, 'day']
  ])('goes over %i days step by %s', (days, bucket) => {
    expect(dashboardPeriod(days, NOW).bucket as string).toBe(bucket);
  });

  it('steps hour by hour from the hour the span starts in up to the current one', () => {
    const { steps } = dashboardPeriod(1, NOW);

    expect(steps).toHaveLength(25);
    expect(steps[0]).toBe('2026-12-14T10:00');
    expect(steps.at(-1)).toBe('2026-12-15T10:00');
  });

  it('steps day by day from the day the span starts in up to today', () => {
    const { steps } = dashboardPeriod(7, NOW);

    expect(steps).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  });

  it('crosses the end of a month and a year', () => {
    const { steps, current } = dashboardPeriod(3, new Date(2027, 0, 1, 0, 15));

    expect(current.fromDay).toBe('2026-12-29');
    expect(steps[0]).toBe('2026-12-29T00:00');
    expect(steps.at(-1)).toBe('2027-01-01T00:00');
  });
});
