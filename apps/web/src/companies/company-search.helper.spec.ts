import { describe, expect, it } from 'vitest';

import { CompanySortEnum, SortOrderEnum } from '@job-agent/shared';

import { queryRecord } from '@/search/query-record.helper';

import { parseCompanySearch, toCompanyAPIQuery, toCompanyQuery } from './company-search.helper';

describe('parseCompanySearch', () => {
  it('starts with the fitting companies of the default countries', () => {
    expect(parseCompanySearch({})).toEqual({
      country: ['none', 'IL', 'UA'],
      matched: true,
      sort: CompanySortEnum.MATCHED,
      order: SortOrderEnum.DESC,
      page: 1,
      pageSize: 25
    });
  });

  it('reads every company and every country from an address that clears them', () => {
    expect(parseCompanySearch(queryRecord('country=&matched=false&closed=true'))).toMatchObject({
      country: [],
      matched: false,
      closed: true
    });
  });

  it('reads repeated countries, upper-cased, and drops what is not a code', () => {
    expect(parseCompanySearch(queryRecord('country=gb&country=Israel&country=us')).country).toEqual(['GB', 'US']);
  });

  it('falls back to the defaults on a wrong value, never failing', () => {
    expect(parseCompanySearch({ sort: 'size', page: '-1', pageSize: '30' })).toMatchObject({
      sort: CompanySortEnum.MATCHED,
      page: 1,
      pageSize: 25
    });
  });
});

describe('toCompanyQuery', () => {
  it('leaves the defaults out of the address', () => {
    expect(toCompanyQuery(parseCompanySearch({})).toString()).toBe('');
  });

  it('writes cleared countries as one empty value and every change from the defaults', () => {
    const search = { ...parseCompanySearch({}), country: [], matched: false, q: 'acme', sort: CompanySortEnum.NAME, page: 2 };

    expect(toCompanyQuery(search).toString()).toBe('country=&q=acme&matched=false&sort=name&page=2');
  });

  it('writes countries other than the defaults one by one', () => {
    expect(toCompanyQuery({ ...parseCompanySearch({}), country: ['GB'] }).getAll('country')).toEqual(['GB']);
  });

  it('reads back what it writes', () => {
    const search = { ...parseCompanySearch({}), country: ['GB'], closed: true as const, order: SortOrderEnum.ASC };

    expect(parseCompanySearch(queryRecord(toCompanyQuery(search)))).toEqual(search);
  });
});

describe('toCompanyAPIQuery', () => {
  it('sends every filter in force, the defaults included, and no country for any', () => {
    const defaults = toCompanyAPIQuery(parseCompanySearch({}));
    const any = toCompanyAPIQuery(parseCompanySearch({ country: '' }));

    expect(defaults.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(defaults.get('matched')).toBe('true');
    expect(defaults.get('page_size')).toBe('25');
    expect(any.has('country')).toBe(false);
  });
});
