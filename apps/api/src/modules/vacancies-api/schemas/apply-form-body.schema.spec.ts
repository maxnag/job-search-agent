import { describe, expect, it } from 'vitest';

import { applyFormBodySchema } from './apply-form-body.schema.js';

describe('applyFormBodySchema', () => {
  it('takes a profile id', () => {
    expect(applyFormBodySchema.parse({ profileId: 3 })).toEqual({ profileId: 3 });
  });

  it.each([
    ['no profile', {}],
    ['a profile id of zero', { profileId: 0 }],
    ['a negative profile id', { profileId: -1 }],
    ['a fractional profile id', { profileId: 1.5 }],
    ['a profile id as text', { profileId: '3' }]
  ])('refuses %s', (_case, body) => {
    expect(applyFormBodySchema.safeParse(body).success).toBe(false);
  });
});
