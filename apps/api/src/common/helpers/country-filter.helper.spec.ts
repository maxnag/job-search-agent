import { describe, expect, it } from 'vitest';

import { countryFilterValue } from './country-filter.helper.js';

describe('countryFilterValue', () => {
  it.each([
    ['a code', ' IL ', 'IL'],
    ['the value of no country', 'none', 'none']
  ])('takes %s', (_case, value, expected) => {
    expect(countryFilterValue().parse(value)).toBe(expected);
  });

  it.each(['Israel', 'I', '', 'NONE'])('refuses %j', value => {
    expect(countryFilterValue().safeParse(value).success).toBe(false);
  });
});
