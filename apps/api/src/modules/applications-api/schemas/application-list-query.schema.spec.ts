import { describe, expect, it } from 'vitest';

import {
  APPLICATION_NO_CHANNEL,
  ApplicationChannelEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  SortOrderEnum
} from '@job-agent/shared';

import { applicationListQuerySchema } from './application-list-query.schema.js';

describe('applicationListQuerySchema', () => {
  it('gives the latest change first, the first page of the default size, when nothing is asked', () => {
    expect(applicationListQuerySchema.parse({})).toEqual({
      sort: ApplicationSortEnum.STATUS_AT,
      order: SortOrderEnum.DESC,
      page: 1,
      pageSize: 25
    });
  });

  it('takes one value and many values of a list alike', () => {
    expect(applicationListQuerySchema.parse({ status: ApplicationStatusEnum.OFFER }).status).toEqual([ApplicationStatusEnum.OFFER]);
    expect(applicationListQuerySchema.parse({ country: ['none', 'IL', 'UA'] }).country).toEqual(['none', 'IL', 'UA']);
  });

  it('takes «no channel» next to the channels', () => {
    expect(applicationListQuerySchema.parse({ channel: [APPLICATION_NO_CHANNEL, ApplicationChannelEnum.FORM] }).channel).toEqual([
      APPLICATION_NO_CHANNEL,
      ApplicationChannelEnum.FORM
    ]);
  });

  it('trims the search and reads the numbers of the address', () => {
    expect(applicationListQuerySchema.parse({ q: '  north ', since_days: '30', page: '2', page_size: '50' })).toMatchObject({
      q: 'north',
      sinceDays: 30,
      page: 2,
      pageSize: 50
    });
  });

  it('reads whether the opened applications are wanted, and leaves it out when the address does not name it', () => {
    expect(applicationListQuerySchema.parse({ viewed: 'false' }).viewed).toBe(false);
    expect(applicationListQuerySchema.parse({ viewed: 'true' }).viewed).toBe(true);
    expect(applicationListQuerySchema.parse({}).viewed).toBeUndefined();
  });

  it.each([
    ['an unknown status', { status: 'ghosted' }],
    ['a word for opened that is no boolean', { viewed: 'maybe' }],
    ['an unknown channel', { channel: 'ats' }],
    ['a country that is no code', { country: 'Israel' }],
    ['an empty search', { q: '   ' }],
    ['a search of 201 characters', { q: 'a'.repeat(201) }],
    ['a period of zero days', { since_days: '0' }],
    ['a page size the list does not offer', { page_size: '30' }],
    ['an unknown sort', { sort: 'title' }]
  ])('refuses %s', (_case, query) => {
    expect(applicationListQuerySchema.safeParse(query).success).toBe(false);
  });
});
