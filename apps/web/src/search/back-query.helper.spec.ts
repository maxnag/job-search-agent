import { describe, expect, it } from 'vitest';

import { backQuery } from './back-query.helper';

describe('backQuery', () => {
  it('carries the query of the list in from', () => {
    expect(backQuery('country=&q=north')).toBe('?from=country%3D%26q%3Dnorth');
  });

  it('adds the values the card needs and leaves out an undefined one', () => {
    expect(backQuery('page=2', { company: 'northwind', other: undefined })).toBe('?from=page%3D2&company=northwind');
    expect(backQuery('', { company: 'northwind' })).toBe('?company=northwind');
  });

  it('gives nothing when there is nothing to carry', () => {
    expect(backQuery('')).toBe('');
    expect(backQuery('', { company: undefined })).toBe('');
  });
});
