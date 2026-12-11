import { describe, expect, it } from 'vitest';

import { countryLabel, countryOptions } from './country-options.helper';

describe('countryLabel', () => {
  it.each([
    ['a code as it is', 'IL', 'IL'],
    ['no country by its label', 'none', 'No country']
  ])('reads %s', (_case, country, expected) => {
    expect(countryLabel(country, 'No country')).toBe(expected);
  });
});

describe('countryOptions', () => {
  it('offers no country first, then the default countries, then the others, each once', () => {
    expect(countryOptions(['DE', 'IL', 'PL', 'DE'], 'No country')).toEqual([
      { value: 'none', label: 'No country' },
      { value: 'IL', label: 'IL' },
      { value: 'UA', label: 'UA' },
      { value: 'DE', label: 'DE' },
      { value: 'PL', label: 'PL' }
    ]);
  });
});
