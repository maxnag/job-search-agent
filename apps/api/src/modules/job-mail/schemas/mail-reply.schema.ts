import { z } from 'zod';

import { MailReplyKindEnum } from '@job-agent/shared';

/**
 * What the LLM reads from the body of a reply about an application; code clips the texts and checks the date
 */
export const mailReplySchema = z.object({
  company: z.string().nullable(),
  position: z.string().nullable(),
  kind: z.enum(MailReplyKindEnum),
  event_date: z.string().nullable(),
  summary: z.string()
});

/**
 * Answer of the reply step
 */
export type MailReplyAnswerType = z.infer<typeof mailReplySchema>;
