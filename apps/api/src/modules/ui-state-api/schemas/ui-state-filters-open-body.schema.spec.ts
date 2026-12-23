import { describe, expect, it } from 'vitest';

import { uiStateFiltersOpenBodySchema } from './ui-state-filters-open-body.schema.js';

describe('uiStateFiltersOpenBodySchema', () => {
  it.each([
    ['an open panel of a computer', { panel: 'vacancies', device: 'desktop', opened: true }],
    ['a folded panel of a phone', { panel: 'company', device: 'phone', opened: false }]
  ])('takes %s', (_case, body) => {
    expect(uiStateFiltersOpenBodySchema.parse(body)).toEqual(body);
  });

  it.each([
    ['an unknown panel', { panel: 'resumes', device: 'phone', opened: true }],
    ['no panel', { device: 'phone', opened: true }],
    ['an unknown kind of screen', { panel: 'vacancies', device: 'tablet', opened: true }],
    ['a state as text', { panel: 'vacancies', device: 'phone', opened: '1' }],
    ['no state', { panel: 'vacancies', device: 'phone' }]
  ])('refuses %s', (_case, body) => {
    expect(uiStateFiltersOpenBodySchema.safeParse(body).success).toBe(false);
  });
});
