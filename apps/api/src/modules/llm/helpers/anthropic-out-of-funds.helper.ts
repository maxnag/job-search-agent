import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import { OutOfFundsReasonEnum } from '@job-agent/shared';

/**
 * Text of a 400 when the prepaid credit balance is empty; the API documents no code for it, so the message is all
 * there is to tell it by
 *
 * @type {string}
 */
const CREDIT_BALANCE_TEXT = 'credit balance is too low';

/**
 * Start of the message of a 400 when a spend limit the owner set on the organization or a workspace is reached
 *
 * @type {string}
 */
const SPEND_LIMIT_TEXT = 'You have reached your specified';

/**
 * Body of an API error, enough to read its message
 *
 * @type {z.ZodObject}
 */
const errorBodySchema = z.object({ error: z.object({ message: z.string() }) });

/**
 * Message of an API error from its body; the message of the SDK error when the body has another shape
 *
 * @param {InstanceType<typeof Anthropic.APIError>} error
 *
 * @returns {string}
 */
function apiErrorMessage(error: InstanceType<typeof Anthropic.APIError>): string {
  const body = errorBodySchema.safeParse(error.error);

  return body.success ? body.data.error.message : error.message;
}

/**
 * Why the Anthropic API refused a request for money, or undefined for any other failure: a payment problem (402), the
 * monthly spend cap of the usage tier (429 `enforced_spend_limit_reached`), a spend limit the owner set (400) or an
 * empty prepaid balance (400)
 *
 * @param {unknown} error
 *
 * @returns {OutOfFundsReasonEnum | undefined}
 */
export function anthropicOutOfFundsReason(error: unknown): OutOfFundsReasonEnum | undefined {
  if (error instanceof Anthropic.PaymentRequiredError) {
    return OutOfFundsReasonEnum.PAYMENT;
  }

  if (error instanceof Anthropic.EnforcedSpendLimitReachedError) {
    return OutOfFundsReasonEnum.TIER_SPEND_CAP;
  }

  if (!(error instanceof Anthropic.BadRequestError)) {
    return undefined;
  }

  const message = apiErrorMessage(error);

  if (message.includes(CREDIT_BALANCE_TEXT)) {
    return OutOfFundsReasonEnum.CREDIT;
  }

  return message.startsWith(SPEND_LIMIT_TEXT) ? OutOfFundsReasonEnum.SPEND_LIMIT : undefined;
}
