import { describe, expect, it } from 'vitest';

import { parseDashboardDays, toDashboardQuery } from './dashboard-search.helper';

describe('parseDashboardDays', () => {
  it.each([
    [{ days: '1' }, 1],
    [{ days: '3' }, 3],
    [{ days: '30' }, 30],
    [{ days: ['3', '30'] }, 3]
  ])('reads the period of %j', (query, days) => {
    expect(parseDashboardDays(query)).toBe(days);
  });

  it.each([[{}], [{ days: '14' }], [{ days: 'week' }], [{ days: '' }]])('takes 7 days for %j', query => {
    expect(parseDashboardDays(query)).toBe(7);
  });
});

describe('toDashboardQuery', () => {
  it('leaves the default period out of the address', () => {
    expect(toDashboardQuery(7)).toBe('');
  });

  it('writes any other period', () => {
    expect(toDashboardQuery(30)).toBe('days=30');
  });
});
