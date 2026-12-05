import { describe, expect, it } from 'vitest';

import { uiStateColorSchemeBodySchema } from './ui-state-color-scheme-body.schema.js';

describe('uiStateColorSchemeBodySchema', () => {
  it.each(['light', 'dark', 'auto'])('takes the scheme %s and gives it to the service in camelCase', scheme => {
    expect(uiStateColorSchemeBodySchema.parse({ color_scheme: scheme })).toEqual({ colorScheme: scheme });
  });

  it.each([
    ['an unknown scheme', { color_scheme: 'sepia' }],
    ['the name of the web', { colorScheme: 'dark' }]
  ])('refuses %s', (_case, body) => {
    expect(uiStateColorSchemeBodySchema.safeParse(body).success).toBe(false);
  });
});
