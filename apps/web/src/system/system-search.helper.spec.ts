import { describe, expect, it } from 'vitest';

import { SystemChartPeriodEnum } from '@job-agent/shared';

import { parseChartPeriod, toChartPeriodQuery } from './system-search.helper';

describe('system search', () => {
  it.each(Object.values(SystemChartPeriodEnum))('reads back the query it writes for %s', period => {
    expect(parseChartPeriod(Object.fromEntries(new URLSearchParams(toChartPeriodQuery(period))))).toBe(period);
  });

  it('takes the default for none and for an unknown period, and writes none for it', () => {
    expect(parseChartPeriod({})).toBe('6h');
    expect(parseChartPeriod({ period: '2h' })).toBe('6h');
    expect(toChartPeriodQuery(SystemChartPeriodEnum.SIX_HOURS)).toBe('');
  });
});
