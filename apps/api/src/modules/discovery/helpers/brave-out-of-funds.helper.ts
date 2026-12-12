import { OutOfFundsReasonEnum } from '@job-agent/shared';

import { braveErrorSchema } from '../schemas/brave-error.schema.js';

/**
 * Status of an answer the API gives when the money ran out
 *
 * @type {number}
 */
const PAYMENT_REQUIRED = 402;

/**
 * `error.code` of each Brave Search refusal for money: prepaid credits spent, the monthly usage limit the owner set
 * reached (both 402), the monthly quota of the plan used up (429); the per-second `RATE_LIMITED` is not about money
 *
 * @type {ReadonlyMap<string, OutOfFundsReasonEnum>}
 */
const OUT_OF_FUNDS_CODES: ReadonlyMap<string, OutOfFundsReasonEnum> = new Map([
  ['CREDIT_EXHAUSTED', OutOfFundsReasonEnum.CREDIT],
  ['USAGE_LIMIT_EXCEEDED', OutOfFundsReasonEnum.SPEND_LIMIT],
  ['QUOTA_LIMITED', OutOfFundsReasonEnum.QUOTA]
]);

/**
 * Why Brave Search refused a request for money, or undefined for any other answer; a 402 without a known code counts
 * as spent credits
 *
 * @param {number} status
 * @param {unknown} body
 *
 * @returns {OutOfFundsReasonEnum | undefined}
 */
export function braveOutOfFundsReason(status: number, body: unknown): OutOfFundsReasonEnum | undefined {
  const answer = braveErrorSchema.safeParse(body);
  const reason = answer.success ? OUT_OF_FUNDS_CODES.get(answer.data.error.code) : undefined;

  return reason ?? (status === PAYMENT_REQUIRED ? OutOfFundsReasonEnum.CREDIT : undefined);
}
