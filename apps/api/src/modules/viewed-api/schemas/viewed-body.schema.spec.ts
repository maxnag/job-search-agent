import { describe, expect, it } from 'vitest';

import { ViewedKindEnum } from '@job-agent/shared';

import { viewedBodySchema } from './viewed-body.schema.js';

describe('viewedBodySchema', () => {
  it.each([
    ['a vacancy by its id', { kind: ViewedKindEnum.VACANCY, key: '7' }],
    ['a company by its name', { kind: ViewedKindEnum.COMPANY, key: 'acme' }]
  ])('takes %s', (_case, body) => {
    expect(viewedBodySchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ['an id that is no number', { kind: ViewedKindEnum.SOURCE, key: 'acme' }],
    ['an id of zero', { kind: ViewedKindEnum.RESUME, key: '0' }],
    ['an empty key', { kind: ViewedKindEnum.COMPANY, key: '' }],
    ['a key too long', { kind: ViewedKindEnum.COMPANY, key: 'a'.repeat(501) }],
    ['an unknown kind', { kind: 'letter', key: '7' }]
  ])('refuses %s', (_case, body) => {
    expect(viewedBodySchema.safeParse(body).success).toBe(false);
  });
});
