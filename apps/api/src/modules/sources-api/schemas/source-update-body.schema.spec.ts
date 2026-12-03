import { describe, expect, it } from 'vitest';

import { sourceUpdateBodySchema } from './source-update-body.schema.js';

describe('sourceUpdateBodySchema', () => {
  it.each([true, false])('takes the switch — %s', isActive => {
    expect(sourceUpdateBodySchema.parse({ is_active: isActive })).toEqual({ isActive });
  });

  it.each([{}, { is_active: 'true' }, { is_active: null }])('refuses %j', body => {
    expect(sourceUpdateBodySchema.safeParse(body).success).toBe(false);
  });
});
