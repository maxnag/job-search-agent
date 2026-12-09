import { z } from 'zod';

import type { IMailReplyCount } from '@job-agent/shared';

/**
 * Answer of `GET /api/mail-replies/count` and of a decision about a reply — the replies left
 */
export const mailReplyCountSchema = z.object({ total: z.number().int().nonnegative() }) satisfies z.ZodType<unknown, IMailReplyCount>;

/**
 * Validated number of the replies tied to no application
 */
export type MailReplyCountType = z.infer<typeof mailReplyCountSchema>;
