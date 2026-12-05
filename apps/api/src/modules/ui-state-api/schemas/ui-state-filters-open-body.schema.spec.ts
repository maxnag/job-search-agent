import { describe, expect, it } from 'vitest';

import { uiStateFiltersOpenBodySchema } from './ui-state-filters-open-body.schema.js';

describe('uiStateFiltersOpenBodySchema', () => {
  it.each([
    ['an open panel of a computer', { device: 'desktop', opened: true }],
    ['a folded panel of a phone', { device: 'phone', opened: false }]
  ])('takes %s', (_case, body) => {
    expect(uiStateFiltersOpenBodySchema.parse(body)).toEqual(body);
  });

  it.each([
    ['an unknown kind of screen', { device: 'tablet', opened: true }],
    ['a state as text', { device: 'phone', opened: '1' }],
    ['no state', { device: 'phone' }]
  ])('refuses %s', (_case, body) => {
    expect(uiStateFiltersOpenBodySchema.safeParse(body).success).toBe(false);
  });
});
