import { describe, expect, it } from 'vitest';

import { vacancyIdOfQuery } from './vacancy-id-query.helper.js';

describe('vacancyIdOfQuery', () => {
  it('reads a text of digits as the id of a vacancy', () => {
    expect(vacancyIdOfQuery('3385')).toBe(3385);
  });

  it('takes the largest id the column holds', () => {
    expect(vacancyIdOfQuery('2147483647')).toBe(2_147_483_647);
  });

  it('names no vacancy past the largest id the column holds', () => {
    expect(vacancyIdOfQuery('2147483648')).toBeUndefined();
  });

  it.each(['north', '12a', '-5', '1.5', ''])('names no vacancy for a text that is not only digits: %j', text => {
    expect(vacancyIdOfQuery(text)).toBeUndefined();
  });
});
