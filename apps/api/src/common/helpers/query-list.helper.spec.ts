import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { queryList } from './query-list.helper.js';

describe('queryList', () => {
  const schema = queryList(z.string().length(2));

  it('makes a value given once a list of one', () => {
    expect(schema.parse('IL')).toEqual(['IL']);
  });

  it('keeps a repeated value as its list', () => {
    expect(schema.parse(['IL', 'UA'])).toEqual(['IL', 'UA']);
  });

  it('leaves a missing value missing', () => {
    expect(schema.parse(undefined)).toBeUndefined();
  });

  it('refuses a list with a wrong value', () => {
    expect(schema.safeParse(['IL', 'Israel']).success).toBe(false);
  });
});
