import { describe, expect, it } from 'vitest';

import { CompanySortEnum, SortOrderEnum } from '@job-agent/shared';

import { companyListQuerySchema } from './company-list-query.schema.js';

describe('companyListQuerySchema', () => {
  it('fills the order and the page when nothing is asked for', () => {
    expect(companyListQuerySchema.parse({})).toEqual({
      sort: CompanySortEnum.MATCHED,
      order: SortOrderEnum.DESC,
      page: 1,
      pageSize: 25
    });
  });

  it('reads the filters from the strings of a query', () => {
    expect(
      companyListQuerySchema.parse({
        q: ' acme ',
        country: 'IL',
        matched: 'true',
        closed: 'false',
        sort: 'name',
        page: '2',
        page_size: '50'
      })
    ).toEqual({
      q: 'acme',
      country: ['IL'],
      matched: true,
      closed: false,
      sort: CompanySortEnum.NAME,
      order: SortOrderEnum.DESC,
      page: 2,
      pageSize: 50
    });
  });

  it('takes the vacancies with no country among the countries', () => {
    expect(companyListQuerySchema.parse({ country: ['none', 'IL'] }).country).toEqual(['none', 'IL']);
  });

  it.each([
    ['an unknown order', { sort: 'size' }],
    ['a page size the list does not offer', { page_size: '30' }],
    ['a country that is not a code', { country: 'Israel' }],
    ['an empty search', { q: ' ' }]
  ])('refuses %s', (_case, query) => {
    expect(companyListQuerySchema.safeParse(query).success).toBe(false);
  });
});
