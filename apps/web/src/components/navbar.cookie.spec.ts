import { describe, expect, it } from 'vitest';

import { NAVBAR_COLLAPSED_COOKIE, NAVBAR_COLLAPSED_COOKIE_MAX_AGE, parseNavbarCollapsed } from './navbar.cookie';

describe('navbar cookie', () => {
  it('carries the project prefix and lives a year', () => {
    expect(NAVBAR_COLLAPSED_COOKIE).toBe('jsa-navbar-collapsed');
    expect(NAVBAR_COLLAPSED_COOKIE_MAX_AGE).toBe(31_536_000);
  });

  it.each([
    ['folded', '1', true],
    ['unfolded', '0', false],
    ['no cookie', undefined, false],
    ['a value of another shape', 'yes', false]
  ])('reads %s', (_case, value, expected) => {
    expect(parseNavbarCollapsed(value)).toBe(expected);
  });
});
