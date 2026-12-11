import { z } from 'zod';

import { OutOfFundsReasonEnum } from '@job-agent/shared';

/**
 * Value of the flag of one paid API out of funds, as stored in Redis
 *
 * @type {z.ZodObject}
 */
export const outOfFundsFlagSchema = z.object({
  reason: z.enum(OutOfFundsReasonEnum),
  since: z.iso.datetime()
});

/**
 * Value of the flag of one paid API out of funds
 */
export type OutOfFundsFlagType = z.infer<typeof outOfFundsFlagSchema>;
