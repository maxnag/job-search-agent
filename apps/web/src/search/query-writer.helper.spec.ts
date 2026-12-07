import { describe, expect, it } from 'vitest';

import { appendAll, appendList, setValues, unlessDefault } from './query-writer.helper';

describe('appendList', () => {
  it('writes nothing for the defaults, order aside', () => {
    const query = new URLSearchParams();

    appendList(query, 'country', ['UA', 'IL'], ['IL', 'UA']);

    expect(query.toString()).toBe('');
  });

  it('writes one empty value for a list cleared from its defaults', () => {
    const query = new URLSearchParams();

    appendList(query, 'country', [], ['IL']);

    expect(query.toString()).toBe('country=');
  });

  it('writes nothing for an empty list without defaults', () => {
    const query = new URLSearchParams();

    appendList(query, 'channel', [], []);

    expect(query.toString()).toBe('');
  });

  it('writes each value of a list that differs', () => {
    const query = new URLSearchParams();

    appendList(query, 'country', ['IL', 'GB'], ['IL']);

    expect(query.toString()).toBe('country=IL&country=GB');
  });
});

describe('appendAll', () => {
  it('writes each value, nothing for an empty list', () => {
    const query = new URLSearchParams();

    appendAll(query, 'stage', ['listed', 'closed']);
    appendAll(query, 'level', []);

    expect(query.toString()).toBe('stage=listed&stage=closed');
  });
});

describe('setValues', () => {
  it('writes each value as text and leaves out an undefined one', () => {
    const query = new URLSearchParams();

    setValues(query, [
      ['q', 'react'],
      ['page', 2],
      ['viewed', false],
      ['city', undefined],
      ['since_days', '']
    ]);

    expect(query.toString()).toBe('q=react&page=2&viewed=false&since_days=');
  });
});

describe('unlessDefault', () => {
  it('gives undefined for the default and the value otherwise', () => {
    expect(unlessDefault(1, 1)).toBeUndefined();
    expect(unlessDefault(2, 1)).toBe(2);
    expect(unlessDefault(false, true)).toBe(false);
  });
});
