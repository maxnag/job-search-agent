/**
 * A request id as it may come from outside: a UUID, nothing else
 *
 * @type {RegExp}
 */
const REQUEST_ID_FORMAT = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/**
 * Whether a value is a request id: a UUID
 *
 * @param {unknown} value
 *
 * @returns {boolean}
 */
export function isRequestId(value: unknown): value is string {
  return typeof value === 'string' && REQUEST_ID_FORMAT.test(value);
}

/**
 * The request id a caller sent when it is a UUID, a new one otherwise: a header is never trusted with a value of
 * another shape
 *
 * @param {unknown} sent
 *
 * @returns {string}
 */
export function requestIdFrom(sent: unknown): string {
  return isRequestId(sent) ? sent : crypto.randomUUID();
}
