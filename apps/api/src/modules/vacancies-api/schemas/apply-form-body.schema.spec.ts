import { describe, expect, it } from 'vitest';

import { applyFormBodySchema } from './apply-form-body.schema.js';

describe('applyFormBodySchema', () => {
  it('takes a profile id', () => {
    expect(applyFormBodySchema.parse({ profile_id: 3 })).toEqual({ profileId: 3 });
  });

  it.each([
    ['no profile', {}],
    ['a profile id of zero', { profile_id: 0 }],
    ['a negative profile id', { profile_id: -1 }],
    ['a fractional profile id', { profile_id: 1.5 }],
    ['a profile id as text', { profile_id: '3' }]
  ])('refuses %s', (_case, body) => {
    expect(applyFormBodySchema.safeParse(body).success).toBe(false);
  });
});
