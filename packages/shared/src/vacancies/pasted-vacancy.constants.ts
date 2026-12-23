/**
 * Longest pasted text a request carries — its JSON stays below the 100 kB body limit of the API in any script
 *
 * @type {number}
 */
export const PASTED_TEXT_MAX_CHARS = 30_000;

/**
 * Longest title of a tab a request carries
 *
 * @type {number}
 */
export const PASTED_TITLE_MAX_CHARS = 300;

/**
 * Longest address of a tab a request carries
 *
 * @type {number}
 */
export const PASTED_URL_MAX_CHARS = 2048;
