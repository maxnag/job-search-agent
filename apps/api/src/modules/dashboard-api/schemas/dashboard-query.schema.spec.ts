import { describe, expect, it } from 'vitest';

import { dashboardQuerySchema } from './dashboard-query.schema.js';

describe('dashboardQuerySchema', () => {
  it('takes 7 days and every country when nothing is asked for', () => {
    expect(dashboardQuerySchema.parse({})).toEqual({ days: 7 });
  });

  it.each(['1', '3', '7', '30'])('reads the period of %s days', days => {
    expect(dashboardQuerySchema.parse({ days }).days).toBe(+days);
  });

  it('reads the countries, the vacancies with no country among them', () => {
    expect(dashboardQuerySchema.parse({ days: '30', country: ['none', 'IL', 'UA'] })).toEqual({ days: 30, country: ['none', 'IL', 'UA'] });
  });

  it.each([
    ['a period the page does not offer', { days: '14' }],
    ['a period that is not a number', { days: 'week' }],
    ['a fraction of a day', { days: '1.5' }],
    ['a country that is not a code', { country: 'Israel' }]
  ])('refuses %s', (_case, query) => {
    expect(dashboardQuerySchema.safeParse(query).success).toBe(false);
  });
});
