import { describe, expect, it } from 'vitest';

import { uiStateSearchBodySchema } from './ui-state-search-body.schema.js';

describe('uiStateSearchBodySchema', () => {
  it.each([
    ['the query of a list', { page: '/vacancies', query: 'stage=listed&country=IL&country=UA&page=3' }],
    ['an empty query — the defaults', { page: '/resumes', query: '' }],
    ['a query of the longest length', { page: '/sources', query: 'a'.repeat(2000) }]
  ])('takes %s', (_case, body) => {
    expect(uiStateSearchBodySchema.parse(body)).toEqual(body);
  });

  it.each([
    ['a query one character too long', { page: '/sources', query: 'a'.repeat(2001) }],
    ['a query with its question mark', { page: '/vacancies', query: '?stage=listed' }],
    ['a query with a fragment', { page: '/vacancies', query: 'stage=listed#top' }],
    ['a page that is no list of the menu', { page: '/companies/acme', query: '' }],
    ['a page with its language', { page: '/uk/vacancies', query: '' }],
    ['no query', { page: '/vacancies' }]
  ])('refuses %s', (_case, body) => {
    expect(uiStateSearchBodySchema.safeParse(body).success).toBe(false);
  });
});
