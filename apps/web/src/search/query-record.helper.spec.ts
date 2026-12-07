import { describe, expect, it } from 'vitest';

import { queryRecord } from './query-record.helper';

describe('queryRecord', () => {
  it('reads a key named once as its value and a key named twice as the list of its values', () => {
    expect(queryRecord('stage=listed&stage=closed&q=react')).toEqual({ stage: ['listed', 'closed'], q: 'react' });
  });

  it('keeps an empty value — an emptied filter', () => {
    expect(queryRecord('country=')).toEqual({ country: '' });
  });

  it('reads URLSearchParams as a text query', () => {
    expect(
      queryRecord(
        new URLSearchParams([
          ['a', '1'],
          ['a', '2']
        ])
      )
    ).toEqual({ a: ['1', '2'] });
  });

  it('gives an empty record for an empty query', () => {
    expect(queryRecord('')).toEqual({});
  });
});
