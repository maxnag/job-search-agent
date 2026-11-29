import { describe, expect, it } from 'vitest';

import { phoneCountry } from './phone-country.helper.js';

describe('phoneCountry', () => {
  it.each([
    ['+972 50 123 4567', 'Israel'],
    ['+972-50-1234567', 'Israel'],
    ['00972501234567', 'Israel'],
    [' +380 (67) 123 45 67 ', 'Ukraine'],
    ['00380671234567', 'Ukraine']
  ])('tells the country of %s', (phone, country) => {
    expect(phoneCountry(phone)).toBe(country);
  });

  it.each([
    ['a local number', '050 123 4567'],
    ['a code it does not know', '+1 555 010 0000'],
    ['a code inside the number', '+1 972 555 0100'],
    ['no number', null],
    ['an empty number', '']
  ])('tells no country for %s', (_case, phone) => {
    expect(phoneCountry(phone)).toBeNull();
  });
});
