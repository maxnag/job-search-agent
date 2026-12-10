import { describe, expect, it } from 'vitest';

import { jobPostingHTML } from './job-posting-h-t-m-l.helper.js';
import { vacancyPageText } from './vacancy-text.helper.js';

const POSTING = {
  '@context': 'https://schema.org/',
  '@type': 'JobPosting',
  title: 'Backend Developer',
  hiringOrganization: { '@type': 'Organization', name: 'Northwind' },
  jobLocation: { '@type': 'Place', address: { addressLocality: 'Haifa', addressRegion: 'Israel', addressCountry: 'Israel' } },
  jobLocationType: 'TELECOMMUTE',
  employmentType: 'FULL_TIME',
  description: '<h3>About the role</h3><p>TypeScript required</p>'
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

  return `<html><head>${tags}</head><body><div id="app"></div></body></html>`;
}

/**
 * The text the LLM gets from a page
 *
 * @param {string} html
 *
 * @returns {string | undefined}
 */
function textOf(html: string): string | undefined {
  const posting = jobPostingHTML(html);

  return posting === undefined ? undefined : vacancyPageText(posting, 10_000);
}

describe('jobPostingHTML', () => {
  it('gives title, company, place without repeats, employment type and the description — never the work mode type', () => {
    expect(textOf(pageWith(JSON.stringify(POSTING)))).toBe(
      'Backend Developer\nNorthwind\nHaifa, Israel\nFULL_TIME\nAbout the role\nTypeScript required'
    );
  });

  it.each([
    ['a list', JSON.stringify([{ '@type': 'Organization', name: 'Northwind' }, POSTING])],
    ['a graph', JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, POSTING] })],
    ['a list of types', JSON.stringify({ ...POSTING, '@type': ['JobPosting', 'Thing'] })]
  ])('finds the posting in %s', (_case, script) => {
    expect(textOf(pageWith(script))).toContain('Backend Developer');
  });

  it('skips a broken script and a posting without a title, and takes the next one', () => {
    const untitled = JSON.stringify({ ...POSTING, title: '  ' });

    expect(textOf(pageWith('{ not json', untitled, JSON.stringify(POSTING)))).toContain('Backend Developer');
  });

  it('drops a field of another shape instead of the posting', () => {
    const odd = JSON.stringify({ ...POSTING, hiringOrganization: 'Northwind', jobLocation: [{ address: 'Tel Aviv' }, { address: 7 }] });

    expect(textOf(pageWith(odd))).toBe('Backend Developer\nTel Aviv\nFULL_TIME\nAbout the role\nTypeScript required');
  });

  it('reads a country given as a named thing and several employment types', () => {
    const posting = JSON.stringify({
      ...POSTING,
      jobLocation: [{ address: { addressLocality: 'Haifa', addressCountry: { name: 'IL' } } }, { address: { addressLocality: 'Kyiv' } }],
      employmentType: ['FULL_TIME', 'CONTRACTOR']
    });

    expect(textOf(pageWith(posting))).toContain('Haifa, IL; Kyiv\nFULL_TIME, CONTRACTOR');
  });

  it('lists every city of a place that names several', () => {
    const posting = JSON.stringify({
      ...POSTING,
      jobLocation: { address: { addressLocality: ['Kyiv', 'Lviv'], addressCountry: 'Ukraine' } }
    });

    expect(textOf(pageWith(posting))).toContain('Kyiv, Lviv, Ukraine');
  });

  it('unescapes a description escaped once more', () => {
    const posting = JSON.stringify({ ...POSTING, description: '&lt;p&gt;TypeScript required&lt;/p&gt;&lt;p&gt;Hybrid&lt;/p&gt;' });

    expect(textOf(pageWith(posting))).toContain('TypeScript required\nHybrid');
  });

  it.each([
    ['a page without JSON-LD', '<main><p>Backend Developer</p></main>'],
    ['JSON-LD of another type', pageWith(JSON.stringify({ '@type': 'Organization', name: 'Northwind' }))],
    ['broken JSON-LD', pageWith('{ "@type": "JobPosting", ')]
  ])('gives nothing for %s', (_case, html) => {
    expect(jobPostingHTML(html)).toBeUndefined();
  });
});
