import { describe, expect, it } from 'vitest';

import { containsWords, sameCompany, samePosition } from './vacancy-similarity.helper.js';

describe('containsWords', () => {
  it('finds the words of the needle standing together, in order', () => {
    expect(containsWords(['senior', 'backend', 'engineer'], ['backend', 'engineer'])).toBe(true);
    expect(containsWords(['backend', 'engineer'], ['backend', 'engineer'])).toBe(true);
  });

  it('refuses words that stand apart or in another order', () => {
    expect(containsWords(['backend', 'platform', 'engineer'], ['backend', 'engineer'])).toBe(false);
    expect(containsWords(['engineer', 'backend'], ['backend', 'engineer'])).toBe(false);
  });

  it('refuses an empty needle and a needle longer than the haystack', () => {
    expect(containsWords(['backend'], [])).toBe(false);
    expect(containsWords(['backend'], ['backend', 'engineer'])).toBe(false);
  });
});

describe('sameCompany', () => {
  it('takes a name inside the other as one company, either way round', () => {
    expect(sameCompany('Port', 'Port.io')).toBe(true);
    expect(sameCompany('Port.io', 'Port')).toBe(true);
  });

  it('ignores case, punctuation and legal suffixes', () => {
    expect(sameCompany('Northwind Ltd.', 'NORTHWIND')).toBe(true);
  });

  it('never matches a name only by a part of a word', () => {
    expect(sameCompany('Port', 'Portainer')).toBe(false);
  });

  it('never matches an empty name', () => {
    expect(sameCompany('', 'Port')).toBe(false);
    expect(sameCompany('Port', '')).toBe(false);
  });
});

describe('samePosition', () => {
  it('takes a title inside the other as one position, either way round', () => {
    expect(samePosition('Senior Full Stack Engineer', 'Full Stack Engineer')).toBe(true);
    expect(samePosition('Full-Stack Engineer', 'Senior Full Stack Engineer')).toBe(true);
  });

  it('tells apart titles whose words differ', () => {
    expect(samePosition('Backend Engineer', 'Frontend Engineer')).toBe(false);
  });
});
