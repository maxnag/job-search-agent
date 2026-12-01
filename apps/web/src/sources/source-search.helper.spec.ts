import { describe, expect, it } from 'vitest';

import { SourceCandidateStatusEnum, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

import { parseSourceSearch, toCandidateAPIQuery, toSourceAPIQuery, toSourceQuery } from './source-search.helper';
import { SourceTabEnum } from './source-tab.enum';

describe('parseSourceSearch', () => {
  it('starts on the sources, switched on, and the proposed candidates', () => {
    expect(parseSourceSearch({})).toEqual({
      tab: SourceTabEnum.SOURCES,
      active: true,
      candidateStatus: SourceCandidateStatusEnum.PROPOSED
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
      candidateStatus: SourceCandidateStatusEnum.PROPOSED
    });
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
      candidateStatus: SourceCandidateStatusEnum.EMPTY
    };

    expect(parseSourceSearch(Object.fromEntries(toSourceQuery(search)))).toEqual(search);
  });
});

describe('toSourceAPIQuery', () => {
  it('counts in the default countries and sends the filters in force', () => {
    const query = toSourceAPIQuery(parseSourceSearch({ status: 'blocked' }));

    expect(query.getAll('country')).toEqual(['IL', 'UA']);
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
