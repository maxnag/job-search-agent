import { describe, expect, it } from 'vitest';

import { ResumeSortEnum, SortOrderEnum } from '@job-agent/shared';

import { parseResumeSearch, toResumeAPIQuery, toResumeQuery } from './resume-search.helper';

describe('resume search', () => {
  it.each([
    ['no order', {}],
    ['an unknown order', { sort: 'nope', order: 'nope' }]
  ])('starts with the latest uploaded for %s', (_case, query) => {
    expect(parseResumeSearch(query)).toEqual({ sort: ResumeSortEnum.UPLOADED_AT, order: SortOrderEnum.DESC });
  });

  it('leaves the defaults out of the address, never out of the query of the API', () => {
    const search = parseResumeSearch({});

    expect(toResumeQuery(search).toString()).toBe('');
    expect(toResumeAPIQuery(search).toString()).toBe('sort=uploadedAt&order=desc');
  });

  it('reads back what it writes', () => {
    const search = { sort: ResumeSortEnum.ID, order: SortOrderEnum.ASC };

    expect(parseResumeSearch(Object.fromEntries(toResumeQuery(search)))).toEqual(search);
  });
});
