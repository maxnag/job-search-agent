import { describe, expect, it } from 'vitest';

import { vacancyFromTextBodySchema } from './vacancy-from-text-body.schema.js';

const BODY = { url: 'https://jobs.board.example/8', page_title: 'Data Engineer', text: 'Northwind is hiring' };

describe('vacancyFromTextBodySchema', () => {
  it('names the title of the tab in camelCase', () => {
    expect(vacancyFromTextBodySchema.parse(BODY)).toEqual({ url: BODY.url, pageTitle: 'Data Engineer', text: BODY.text });
  });

  it.each([
    ['a script address', { ...BODY, url: 'javascript:alert(1)' }],
    ['a file address', { ...BODY, url: 'file:///etc/hosts' }],
    ['a long address', { ...BODY, url: `https://jobs.board.example/${'a'.repeat(2048)}` }],
    ['a long title', { ...BODY, page_title: 'a'.repeat(301) }],
    ['a long text', { ...BODY, text: 'a'.repeat(30_001) }]
  ])('refuses %s', (_name, body) => {
    expect(vacancyFromTextBodySchema.safeParse(body).success).toBe(false);
  });
});
