import { describe, expect, it } from 'vitest';

import { SystemChartPeriodEnum } from '@job-agent/shared';

import { chartMoments, chartRange } from './chart-range.helper.js';

describe('chartRange', () => {
  it('ends on the last whole step, so a refresh keeps the points', () => {
    const first = chartRange(SystemChartPeriodEnum.HOUR, new Date('2026-12-20T10:00:01Z'));
    const second = chartRange(SystemChartPeriodEnum.HOUR, new Date('2026-12-20T10:00:29Z'));

    expect(first).toEqual(second);
    expect(first.end * 1000).toBe(Date.parse('2026-12-20T10:00:00Z'));
    expect(first.end - first.start).toBe(3600);
  });

  it.each(Object.values(SystemChartPeriodEnum))('gives %s at most 200 points, both ends included', period => {
    const range = chartRange(period, new Date('2026-12-20T10:00:00Z'));
    const moments = chartMoments(range);

    expect(moments.length).toBeLessThanOrEqual(200);
    expect([moments[0], moments.at(-1)]).toEqual([range.start, range.end]);
  });
});
