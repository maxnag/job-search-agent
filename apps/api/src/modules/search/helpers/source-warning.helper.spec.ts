import { describe, expect, it } from 'vitest';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { looksLikePosting, similarSources } from './source-warning.helper.js';

/**
 * A stored source
 *
 * @param {number} sourceId
 * @param {string} name
 * @param {string} url
 * @param {SourceFetchModeEnum} mode
 *
 * @returns {SourceRowType}
 */
function source(sourceId: number, name: string, url: string, mode = SourceFetchModeEnum.HTML): SourceRowType {
  return { source_id: sourceId, source_name: name, source_url: url, source_fetch_mode: mode } as SourceRowType;
}

describe('similarSources', () => {
  it.each([
    ['the same site, www aside', source(2, 'Other', 'https://www.northwind.example/jobs')],
    ['the same company name, legal suffix aside', source(2, 'North Wind Ltd', 'https://unrelated.example/jobs')],
    ['a board named as the domain', source(2, 'Northwind', 'https://jobs.lever.co/nw', SourceFetchModeEnum.ATS)],
    ['a site whose domain is the name', source(2, 'Other', 'https://careers.northwind.co.il/jobs')]
  ])('finds %s', (_case, other) => {
    expect(similarSources(source(1, 'North Wind', 'https://northwind.example/careers'), [other])).toEqual([other]);
  });

  it.each([
    ['the source itself', source(1, 'North Wind', 'https://northwind.example/careers')],
    ['another company', source(2, 'Contoso', 'https://contoso.example/careers')],
    ['a sender of job alerts', source(2, 'North Wind', 'mailto:@northwind.example', SourceFetchModeEnum.JOB_MAIL)],
    ['the source of the vacancies added by hand', source(2, 'North Wind', 'manual:', SourceFetchModeEnum.MANUAL)]
  ])('leaves out %s', (_case, other) => {
    expect(similarSources(source(1, 'North Wind', 'https://northwind.example/careers'), [other])).toEqual([]);
  });

  it('does not take two boards of one system for one company', () => {
    const board = source(1, 'Northwind', 'https://jobs.lever.co/northwind', SourceFetchModeEnum.ATS);

    expect(similarSources(board, [source(2, 'Contoso', 'https://jobs.lever.co/contoso', SourceFetchModeEnum.ATS)])).toEqual([]);
  });

  it('compares a stored link without a host by its name alone', () => {
    expect(similarSources(source(1, 'Northwind', 'https://nw.example/jobs'), [source(2, 'Contoso', 'not a link')])).toEqual([]);
  });
});

describe('looksLikePosting', () => {
  it.each(['https://northwind.example/positions/position-29_476', 'https://northwind.example/en/Jobs/123/apply'])('is true for %s', url => {
    expect(looksLikePosting(url)).toBe(true);
  });

  it.each([
    'https://northwind.example/careers',
    'https://northwind.example/2026/jobs',
    'https://northwind.example/jobs/senior',
    'not a link'
  ])('is false for %s', url => {
    expect(looksLikePosting(url)).toBe(false);
  });
});
