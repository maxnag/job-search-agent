import type { SourceRegistrationErrorCodeEnum } from '../enums/source-registration-error-code.enum.js';

/**
 * A link that was not added as a source, with a code for the caller to act on; the message starts with the code
 */
export class SourceRegistrationError extends Error {
  /**
   * @param {SourceRegistrationErrorCodeEnum} code
   * @param {string} detail A sentence for the owner
   * @param {ErrorOptions} [options]
   */
  constructor(
    readonly code: SourceRegistrationErrorCodeEnum,
    readonly detail: string,
    options?: ErrorOptions
  ) {
    super(`${code}: ${detail}`, options);
    this.name = SourceRegistrationError.name;
  }
}
