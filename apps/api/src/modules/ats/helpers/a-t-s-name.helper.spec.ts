import { describe, expect, it } from 'vitest';

import { isBoardName, isPostingId } from './a-t-s-name.helper.js';

describe('isBoardName', () => {
  it.each(['northwind', 'Contoso', 'fabrikam-il', 'a.b_c', 'a'.repeat(100)])('takes %s', name => {
    expect(isBoardName(name)).toBe(true);
  });

  it.each([undefined, '', '-northwind', '.hidden', 'a/b', 'a b', 'a'.repeat(101)])('refuses %j', name => {
    expect(isBoardName(name)).toBe(false);
  });
});

describe('isPostingId', () => {
  it.each(['4012345', 'C2.D41', '1c2d3e4f-0000-4000-8000-000000000001', 'a_b', 'a'.repeat(100)])('takes %s', id => {
    expect(isPostingId(id)).toBe(true);
  });

  it.each(['', '-4012345', '.hidden', '../4012345', 'a/b', 'a b', 'a'.repeat(101)])('refuses "%s"', id => {
    expect(isPostingId(id)).toBe(false);
  });
});
