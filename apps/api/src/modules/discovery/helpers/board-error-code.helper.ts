/**
 * An error message that starts with its code
 *
 * @type {RegExp}
 */
const CODED_MESSAGE = /^([A-Z][A-Z0-9_]*): /;

/**
 * Code of an error without one
 *
 * @type {string}
 */
const UNKNOWN_CODE = 'UNKNOWN';

/**
 * Code of the error a board was not read with — stored instead of the message, which may quote the answer
 *
 * @param {unknown} error
 *
 * @returns {string}
 */
export function boardErrorCode(error: unknown): string {
  return CODED_MESSAGE.exec(error instanceof Error ? error.message : '')?.[1] ?? UNKNOWN_CODE;
}
