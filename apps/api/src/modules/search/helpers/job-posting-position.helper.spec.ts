import { describe, expect, it } from 'vitest';

import type { JobPostingJSONLDType } from '../../extraction/schemas/job-posting-json-ld.schema.js';
import { jobPostingPosition } from './job-posting-position.helper.js';

const URL = 'https://jobs.example.com/jobs/1-backend/';

/**
 * A posting with the given fields
 *
 * @param {Partial<JobPostingJSONLDType>} changes
 *
 * @returns {JobPostingJSONLDType}
 */
function posting(changes: Partial<JobPostingJSONLDType> = {}): JobPostingJSONLDType {
  return {
    title: 'Backend Developer',
    hiringOrganization: { name: 'Northwind' },
    jobLocation: { address: { addressLocality: 'Kyiv', addressCountry: 'Ukraine' } },
    ...changes
  };
}

describe('jobPostingPosition', () => {
  it('takes the title, the company and the place; work mode, role and level are left to later steps', () => {
    expect(jobPostingPosition(URL, posting())).toEqual({
      url: URL,
      title: 'Backend Developer',
      company: 'Northwind',
      country: 'UA',
      city: 'Kyiv',
      workMode: null,
      roleFamily: null,
      level: null
    });
  });

  it('answers undefined without a company', () => {
    expect(jobPostingPosition(URL, posting({ hiringOrganization: undefined }))).toBeUndefined();
    expect(jobPostingPosition(URL, posting({ hiringOrganization: { name: '  ' } }))).toBeUndefined();
  });

  describe('country', () => {
    it.each([
      ['an English name', 'Israel', 'IL'],
      ['a name in another case', 'ukraine', 'UA'],
      ['a two-letter code', 'il', 'IL'],
      ['a named thing', { name: 'Poland' }, 'PL']
    ])('reads %s', (_case, addressCountry, expected) => {
      const position = jobPostingPosition(URL, posting({ jobLocation: { address: { addressCountry } } }));

      expect(position?.country).toBe(expected);
    });

    it.each([
      ['a region, not a country', 'Europe'],
      ['a code of private use', 'ZZ'],
      ['nothing', undefined]
    ])('gives null for %s', (_case, addressCountry) => {
      expect(jobPostingPosition(URL, posting({ jobLocation: { address: { addressCountry } } }))?.country).toBeNull();
    });

    it('gives null for an address written as text', () => {
      expect(jobPostingPosition(URL, posting({ jobLocation: { address: 'Kyiv, Ukraine' } }))?.country).toBeNull();
    });
  });

  describe('city', () => {
    it('takes the first of several cities and the first of several places', () => {
      const position = jobPostingPosition(
        URL,
        posting({
          jobLocation: [{ address: { addressLocality: ['Lviv', 'Kyiv'], addressCountry: 'UA' } }, { address: { addressLocality: 'Haifa' } }]
        })
      );

      expect(position).toMatchObject({ city: 'Lviv', country: 'UA' });
    });

    it('gives null without a city', () => {
      expect(jobPostingPosition(URL, posting({ jobLocation: undefined }))).toMatchObject({ city: null, country: null });
    });
  });

  it('clips a long title and company', () => {
    const position = jobPostingPosition(URL, posting({ title: 'T'.repeat(300), hiringOrganization: { name: 'C'.repeat(200) } }));

    expect(position?.title).toHaveLength(200);
    expect(position?.company).toHaveLength(120);
  });
});
