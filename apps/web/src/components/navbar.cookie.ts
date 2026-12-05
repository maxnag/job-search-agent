/**
 * Name of the cookie that remembers the menu of a computer folded into a strip of icons — the server reads it, so the
 * page comes with the menu as it was left. Prefixed with the project: the projects on `localhost` share the cookies of
 * the host
 *
 * @type {string}
 */
export const NAVBAR_COLLAPSED_COOKIE = 'jsa-navbar-collapsed';

/**
 * How long the cookie lives, in seconds — a year
 *
 * @type {number}
 */
export const NAVBAR_COLLAPSED_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * The menu is folded only when the cookie says `1`; anything else, the cookie missing included, leaves it unfolded
 *
 * @param {string | undefined} value
 *
 * @returns {boolean}
 */
export function parseNavbarCollapsed(value: string | undefined): boolean {
  return value === '1';
}
