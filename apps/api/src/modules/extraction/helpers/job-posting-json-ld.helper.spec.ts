import { describe, expect, it } from 'vitest';

import { jobPostingJSONLD } from './job-posting-json-ld.helper.js';

const POSTING = {
  '@context': 'https://schema.org/',
  '@type': 'JobPosting',
  title: 'Backend Developer',
  hiringOrganization: { '@type': 'Organization', name: 'Northwind' },
  jobLocation: { '@type': 'Place', address: { addressLocality: ['Kyiv', 'Lviv'], addressCountry: 'Ukraine' } }
};

/**
 * A page that carries the given JSON-LD
 *
 * @param {...string} scripts Texts of the JSON-LD scripts
 *
 * @returns {string}
 */
function pageWith(...scripts: string[]): string {
  const tags = scripts.map(script => `<script type="application/ld+json">${script}</script>`).join('');

  return `<html><head>${tags}</head><body></body></html>`;
}

describe('jobPostingJSONLD', () => {
  it('reads the posting of a page, several cities included', () => {
    expect(jobPostingJSONLD(pageWith(JSON.stringify(POSTING)))).toMatchObject({
      title: 'Backend Developer',
      hiringOrganization: { name: 'Northwind' },
      jobLocation: { address: { addressLocality: ['Kyiv', 'Lviv'], addressCountry: 'Ukraine' } }
    });
  });

  it('finds the posting in a list, in @graph and under a list of types', () => {
    const graph = {
      '@graph': [
        { '@type': 'Organization', name: 'Northwind' },
        { ...POSTING, '@type': ['JobPosting'] }
      ]
    };

    expect(jobPostingJSONLD(pageWith(JSON.stringify([{ '@type': 'WebPage' }, POSTING])))?.title).toBe('Backend Developer');
    expect(jobPostingJSONLD(pageWith(JSON.stringify(graph)))?.title).toBe('Backend Developer');
  });

  it('skips a broken script and a posting without a title, takes the next one', () => {
    const page = pageWith('{ broken', JSON.stringify({ ...POSTING, title: '' }), JSON.stringify({ ...POSTING, title: 'Data Engineer' }));

    expect(jobPostingJSONLD(page)?.title).toBe('Data Engineer');
  });

  it('answers undefined for a page without a posting', () => {
    expect(jobPostingJSONLD(pageWith(JSON.stringify({ '@type': 'Organization', name: 'Northwind' })))).toBeUndefined();
    expect(jobPostingJSONLD('<html><body>No data</body></html>')).toBeUndefined();
  });
});
