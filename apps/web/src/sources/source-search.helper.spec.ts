import { describe, expect, it } from 'vitest';

import {
  SortOrderEnum,
  SourceCandidateSortEnum,
  SourceCandidateStatusEnum,
  SourceFetchModeEnum,
  SourceSortEnum,
  SourceStatusEnum
} from '@job-agent/shared';

import { parseSourceSearch, toCandidateAPIQuery, toSourceAPIQuery, toSourceQuery } from './source-search.helper';
import { SourceTabEnum } from './source-tab.enum';

describe('parseSourceSearch', () => {
  it('starts on the sources, switched on, and the proposed candidates', () => {
    expect(parseSourceSearch({})).toEqual({
      tab: SourceTabEnum.SOURCES,
      active: true,
      candidateStatus: SourceCandidateStatusEnum.PROPOSED,
      sort: SourceSortEnum.ID,
      order: SortOrderEnum.DESC,
      candidateSort: SourceCandidateSortEnum.CHECKED_AT,
      candidateOrder: SortOrderEnum.DESC
    });
  });

  it('reads an emptied switch and status as any', () => {
    expect(parseSourceSearch({ active: '', candidate_status: '' })).toMatchObject({ active: undefined, candidateStatus: undefined });
  });

  it('reads the tab and the filters, a wrong value being no filter', () => {
    expect(parseSourceSearch({ tab: 'candidates', status: 'blocked', fetch_mode: 'nope', active: 'false' })).toEqual({
      tab: SourceTabEnum.CANDIDATES,
      status: SourceStatusEnum.BLOCKED,
      fetchMode: undefined,
      active: false,
      candidateStatus: SourceCandidateStatusEnum.PROPOSED,
      sort: SourceSortEnum.ID,
      order: SortOrderEnum.DESC,
      candidateSort: SourceCandidateSortEnum.CHECKED_AT,
      candidateOrder: SortOrderEnum.DESC
    });
  });
});

describe('the orders', () => {
  it('take the defaults for unknown values', () => {
    expect(parseSourceSearch({ sort: 'nope', order: 'nope', candidate_sort: 'nope', candidate_order: 'nope' })).toMatchObject({
      sort: SourceSortEnum.ID,
      order: SortOrderEnum.DESC,
      candidateSort: SourceCandidateSortEnum.CHECKED_AT,
      candidateOrder: SortOrderEnum.DESC
    });
  });

  it('go to the API with each list', () => {
    const search = parseSourceSearch({ sort: 'name', order: 'asc', candidate_sort: 'id', candidate_order: 'asc' });

    expect(toSourceAPIQuery(search).get('sort')).toBe('name');
    expect(toSourceAPIQuery(search).get('order')).toBe('asc');
    expect(toCandidateAPIQuery(search).toString()).toBe('sort=id&order=asc&status=proposed');
  });
});

describe('toSourceQuery', () => {
  it('leaves the defaults out of the address', () => {
    expect(toSourceQuery(parseSourceSearch({})).toString()).toBe('');
  });

  it('writes the tab, the filters and any switch or status as an empty value', () => {
    const search = {
      ...parseSourceSearch({}),
      tab: SourceTabEnum.CANDIDATES,
      fetchMode: SourceFetchModeEnum.ATS,
      active: undefined,
      candidateStatus: undefined
    };

    expect(toSourceQuery(search).toString()).toBe('tab=candidates&fetch_mode=ats&active=&candidate_status=');
  });

  it('reads back what it writes', () => {
    const search = {
      ...parseSourceSearch({}),
      status: SourceStatusEnum.OK,
      active: false,
      candidateStatus: SourceCandidateStatusEnum.EMPTY,
      sort: SourceSortEnum.NAME,
      order: SortOrderEnum.ASC,
      candidateSort: SourceCandidateSortEnum.ID,
      candidateOrder: SortOrderEnum.ASC
    };

    expect(parseSourceSearch(Object.fromEntries(toSourceQuery(search)))).toEqual(search);
  });
});

describe('toSourceAPIQuery', () => {
  it('counts in the default countries and sends the filters in force', () => {
    const query = toSourceAPIQuery(parseSourceSearch({ status: 'blocked' }));

    expect(query.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(query.get('status')).toBe('blocked');
    expect(query.get('active')).toBe('true');
  });
});

describe('toCandidateAPIQuery', () => {
  it('asks the proposed by default and every status for any', () => {
    expect(toCandidateAPIQuery(parseSourceSearch({})).get('status')).toBe('proposed');
    expect(toCandidateAPIQuery(parseSourceSearch({ candidate_status: '' })).has('status')).toBe(false);
  });
});
