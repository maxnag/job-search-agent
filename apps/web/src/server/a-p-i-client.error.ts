import 'server-only';

import type { APIErrorCodeEnum } from './a-p-i-error-code.enum';

/**
 * A request of the web server to the API failed; the code says why, the cause keeps the original error
 */
export class APIClientError extends Error {
  /**
   * @param {APIErrorCodeEnum} code
   * @param {string} message
   * @param {unknown} [cause]
   * @param {string} [apiCode] The code the API answered an error with — `REQUEST_INVALID`, `SOURCE_URL_INVALID` …
   */
  constructor(
    readonly code: APIErrorCodeEnum,
    message: string,
    cause?: unknown,
    readonly apiCode?: string
  ) {
    super(message, { cause });
    this.name = 'APIClientError'; /** A literal: the build shortens the name of the class */
  }
}
