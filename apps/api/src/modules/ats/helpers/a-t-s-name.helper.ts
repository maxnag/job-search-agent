/**
 * A board name: a site name, a board token or a Comeet slug
 *
 * @type {RegExp}
 */
const BOARD_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/**
 * Id of a position on a board, as the link carries it — a number, a UUID, a Comeet uid
 *
 * @type {RegExp}
 */
const POSTING_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/**
 * The name may be a board of a system — its links and requests are built from it
 *
 * @param {string | undefined} name
 *
 * @returns {boolean}
 */
export function isBoardName(name: string | undefined): name is string {
  return name !== undefined && BOARD_NAME.test(name);
}

/**
 * The id may be one of a position — a link of a form is built from it
 *
 * @param {string} externalId
 *
 * @returns {boolean}
 */
export function isPostingId(externalId: string): boolean {
  return POSTING_ID.test(externalId);
}
