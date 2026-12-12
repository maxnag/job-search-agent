import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { countryCode, enumOr, listOf, pageNumber, pageSize, searchText, sortOrder } from './search-fields.schema';

const ColorEnum = { RED: 'red', BLUE: 'blue' } as const;

describe('searchText', () => {
  it('trims a text, an empty or a wrong one is none', () => {
    const schema = searchText();

    expect(schema.parse('  react ')).toBe('react');
    expect(schema.parse('   ')).toBeUndefined();
    expect(schema.parse(undefined)).toBeUndefined();
    expect(schema.parse(['a', 'b'])).toBeUndefined();
  });
});

describe('listOf', () => {
  const schema = listOf(z.enum(ColorEnum), ['red']);

  it('gives the defaults when the query does not name the filter, or names it wrongly', () => {
    expect(schema.parse(undefined)).toEqual(['red']);
    expect(schema.parse(5)).toEqual(['red']);
  });

  it('reads one value or several and drops the unknown ones', () => {
    expect(schema.parse('blue')).toEqual(['blue']);
    expect(schema.parse(['blue', 'green', 'red'])).toEqual(['blue', 'red']);
  });

  it('reads an empty value as an empty list, not the defaults', () => {
    expect(schema.parse('')).toEqual([]);
  });
});

describe('countryCode', () => {
  it('reads two letters in upper case', () => {
    expect(countryCode().parse(' il ')).toBe('IL');
  });

  it('reads the value of no country as it is', () => {
    expect(countryCode().parse(' none ')).toBe('none');
  });

  it.each(['ISR', 'I', '1a', '', 'NONE'])('refuses %j', value => {
    expect(countryCode().safeParse(value).success).toBe(false);
  });
});

describe('enumOr and sortOrder', () => {
  it('gives a known value as it is and the fallback for a missing or a wrong one', () => {
    const schema = enumOr(ColorEnum, 'blue');

    expect(schema.parse('red')).toBe('red');
    expect(schema.parse(undefined)).toBe('blue');
    expect(schema.parse('green')).toBe('blue');
  });

  it('orders the latest first unless told otherwise', () => {
    expect(sortOrder().parse(undefined)).toBe('desc');
    expect(sortOrder().parse('asc')).toBe('asc');
    expect(sortOrder('asc' as never).parse('sideways')).toBe('asc');
  });
});

describe('pageNumber', () => {
  it('reads a positive whole number, else the first page', () => {
    expect(pageNumber().parse('3')).toBe(3);
    expect(pageNumber().parse(undefined)).toBe(1);
    expect(pageNumber().parse('0')).toBe(1);
    expect(pageNumber().parse('1.5')).toBe(1);
  });
});

describe('pageSize', () => {
  it('reads one of the offered sizes, else the default 25', () => {
    expect(pageSize().parse('50')).toBe(50);
    expect(pageSize().parse('100')).toBe(100);
    expect(pageSize().parse('30')).toBe(25);
    expect(pageSize().parse(undefined)).toBe(25);
  });
});
