import type { OutOfFundsProviderEnum, OutOfFundsReasonEnum } from '@job-agent/shared';

import { OUT_OF_FUNDS_ERROR_CODES, OUT_OF_FUNDS_PROVIDER_NAMES } from '../constants/out-of-funds.constants.js';

/**
 * Error of a request a paid API refused for money, or did not get because the flag of that API is set. Whether the
 * job retries it is told by `PERMANENT_CODES` by its code
 *
 * @param {OutOfFundsProviderEnum} provider
 * @param {OutOfFundsReasonEnum} reason
 * @param {unknown} [cause]
 *
 * @returns {Error}
 */
export function outOfFundsError(provider: OutOfFundsProviderEnum, reason: OutOfFundsReasonEnum, cause?: unknown): Error {
  return new Error(
    `${OUT_OF_FUNDS_ERROR_CODES[provider]}: ${OUT_OF_FUNDS_PROVIDER_NAMES[provider]} refused for money (${reason})`,
    cause === undefined ? undefined : { cause }
  );
}

/**
 * Whether an error is a refusal of a paid API for money. Such an error always reaches the job or the command: a
 * fallback that swallows it would finish the work without the API and lose it
 *
 * @param {unknown} error
 *
 * @returns {boolean}
 */
export function isOutOfFundsError(error: unknown): boolean {
  return error instanceof Error && Object.values(OUT_OF_FUNDS_ERROR_CODES).some(code => error.message.startsWith(`${code}:`));
}
