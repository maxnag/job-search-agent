import { describe, expect, it } from 'vitest';

import { splitName } from './split-name.helper.js';

describe('splitName', () => {
  it.each([
    ['Olena Kovalenko', 'Olena', 'Kovalenko'],
    ['  Olena   Kovalenko  ', 'Olena', 'Kovalenko'],
    ['Olena Maria Kovalenko', 'Olena', 'Maria Kovalenko'],
    ['Olena', 'Olena', null]
  ])('splits "%s" into the first name and the rest', (name, firstName, lastName) => {
    expect(splitName(name)).toEqual({ firstName, lastName });
  });

  it.each([null, '', '   '])('has no name in %j', name => {
    expect(splitName(name)).toEqual({ firstName: null, lastName: null });
  });
});
