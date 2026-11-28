import { describe, expect, it } from 'vitest';

import { resumeExtractionSchema } from './resume-extraction.schema.js';

/**
 * An answer of the LLM with one job of the given period
 *
 * @param {string | null} start
 * @param {string | null} end
 *
 * @returns {Record<string, unknown>}
 */
function answer(start: string | null, end: string | null): Record<string, unknown> {
  return {
    is_resume: true,
    positions: [{ title: 'Backend Developer', company: 'Northwind', start, end, skills: [] }],
    claimed_skills: [],
    languages: []
  };
}

describe('resumeExtractionSchema', () => {
  it.each([
    ['a year and a month', '2019-03', '2021-12'],
    ['years only', '2019', '2021'],
    ['a current job', '2024-01', null],
    ['no dates', null, null]
  ])('takes a job with %s', (_case, start, end) => {
    expect(resumeExtractionSchema.safeParse(answer(start, end)).success).toBe(true);
  });

  it.each([
    ['a month in words', 'March 2019', null],
    ['a slash', '03/2019', null],
    ['an end in words', '2019-03', 'Present'],
    ['a month out of range', '2019-13', null],
    ['a single-digit month', '2019-3', null]
  ])('refuses a job with %s', (_case, start, end) => {
    expect(resumeExtractionSchema.safeParse(answer(start, end)).success).toBe(false);
  });

  it('needs the answer whether the document is a resume', () => {
    const { is_resume: _isResume, ...rest } = answer(null, null);

    expect(resumeExtractionSchema.safeParse(rest).success).toBe(false);
  });
});
