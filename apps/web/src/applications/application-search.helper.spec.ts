import { describe, expect, it } from 'vitest';

import {
  APPLICATION_NO_CHANNEL,
  ApplicationChannelEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  SortOrderEnum
} from '@job-agent/shared';

import { queryRecord } from '@/search/query-record.helper';

import { parseApplicationSearch, toApplicationAPIQuery, toApplicationQuery } from './application-search.helper';

const DEFAULTS = parseApplicationSearch({});

describe('parseApplicationSearch', () => {
  it('gives the applications still under way in Israel and Ukraine, the latest change first, without filters', () => {
    expect(DEFAULTS).toEqual({
      q: undefined,
      status: [
        ApplicationStatusEnum.APPLIED,
        ApplicationStatusEnum.RESPONDED,
        ApplicationStatusEnum.INTERVIEW,
        ApplicationStatusEnum.OFFER
      ],
      channel: [],
      country: ['none', 'IL', 'UA'],
      sinceDays: undefined,
      viewed: false,
      sort: ApplicationSortEnum.STATUS_AT,
      order: SortOrderEnum.DESC,
      page: 1,
      pageSize: 25
    });
  });

  it('reads an empty list as "any", apart from the default', () => {
    expect(parseApplicationSearch({ status: '', country: '' })).toMatchObject({ status: [], country: [] });
  });

  it('reads the lists of the address, the countries in capitals, unknown values dropped', () => {
    expect(
      parseApplicationSearch({
        status: [ApplicationStatusEnum.REJECTED, 'ghosted'],
        channel: [ApplicationChannelEnum.EMAIL, APPLICATION_NO_CHANNEL, 'ats'],
        country: [' il ', 'Israel', 'de']
      })
    ).toMatchObject({
      status: [ApplicationStatusEnum.REJECTED],
      channel: [ApplicationChannelEnum.EMAIL, APPLICATION_NO_CHANNEL],
      country: ['IL', 'DE']
    });
  });

  it('reads a query of the address, one value of a list as a list', () => {
    expect(parseApplicationSearch(queryRecord('status=offer&country=UA&q=north&since_days=30&page=2'))).toMatchObject({
      status: [ApplicationStatusEnum.OFFER],
      country: ['UA'],
      channel: [],
      q: 'north',
      sinceDays: 30,
      page: 2
    });
  });

  it.each([
    ['a period the filter does not offer', { since_days: '14' }, { sinceDays: undefined }],
    ['a page that is no number', { page: 'two' }, { page: 1 }],
    ['a page size the list does not offer', { page_size: '30' }, { pageSize: 25 }],
    ['an unknown sort', { sort: 'title' }, { sort: ApplicationSortEnum.STATUS_AT }],
    ['a blank search', { q: '   ' }, { q: undefined }],
    ['a word for opened that is no boolean', { viewed: 'yes' }, { viewed: false }]
  ])('falls back to the default for %s', (_case, query, expected) => {
    expect(parseApplicationSearch(query)).toMatchObject(expected);
  });
});

describe('toApplicationQuery', () => {
  it('shows the opened applications only when the address asks for them', () => {
    expect(parseApplicationSearch({ viewed: 'true' }).viewed).toBe(true);
    expect(toApplicationQuery({ ...DEFAULTS, viewed: true }).toString()).toBe('viewed=true');
  });

  it('writes nothing for the defaults', () => {
    expect(toApplicationQuery(DEFAULTS).toString()).toBe('');
  });

  it('writes the defaults in another order as no change', () => {
    expect(toApplicationQuery({ ...DEFAULTS, country: ['UA', 'none', 'IL'] }).toString()).toBe('');
  });

  it('writes an emptied list as "any", so it stays apart from the default', () => {
    expect(toApplicationQuery({ ...DEFAULTS, status: [], country: [] }).toString()).toBe('status=&country=');
  });

  it('writes what differs from the defaults', () => {
    expect(
      toApplicationQuery({
        ...DEFAULTS,
        q: 'north',
        status: [ApplicationStatusEnum.REJECTED],
        channel: [APPLICATION_NO_CHANNEL],
        country: ['IL'],
        sinceDays: 30,
        sort: ApplicationSortEnum.COMPANY,
        order: SortOrderEnum.ASC,
        page: 3,
        pageSize: 50
      }).toString()
    ).toBe('status=rejected&channel=none&country=IL&q=north&since_days=30&sort=company&order=asc&page=3&page_size=50');
  });

  it('reads back what it wrote', () => {
    const search = { ...DEFAULTS, status: [], channel: [ApplicationChannelEnum.FORM], country: ['UA'], sinceDays: 7 };

    expect(parseApplicationSearch(queryRecord(toApplicationQuery(search)))).toEqual(search);
  });
});

describe('toApplicationAPIQuery', () => {
  it('sends every filter in force, the defaults included, and no empty list', () => {
    expect(toApplicationAPIQuery({ ...DEFAULTS, status: [] }).toString()).toBe(
      'country=none&country=IL&country=UA&viewed=false&sort=statusAt&order=desc&page=1&page_size=25'
    );
  });

  it('sends the search and the period', () => {
    expect(toApplicationAPIQuery({ ...DEFAULTS, q: 'north', sinceDays: 7, channel: [APPLICATION_NO_CHANNEL] }).toString()).toContain(
      'channel=none'
    );
    expect(toApplicationAPIQuery({ ...DEFAULTS, q: 'north', sinceDays: 7 }).get('q')).toBe('north');
    expect(toApplicationAPIQuery({ ...DEFAULTS, q: 'north', sinceDays: 7 }).get('since_days')).toBe('7');
  });

  it('asks for every application, the opened ones included, when they are shown', () => {
    expect(toApplicationAPIQuery({ ...DEFAULTS, viewed: true }).has('viewed')).toBe(false);
  });
});
