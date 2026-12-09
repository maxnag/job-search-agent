import { z } from 'zod';

import { type IMailReplyList, MailReplyKindEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/mail-replies` — the replies tied to no single application
 */
export const mailReplyListSchema = z
  .object({
    total: z.number().int().nonnegative(),
    mail_replies: z.array(
      z
        .object({
          job_mail_message_id: z.number().int(),
          kind: z.enum(MailReplyKindEnum),
          company: z.string().nullable(),
          position: z.string().nullable(),
          summary: z.string().nullable(),
          event_date: z.string().nullable(),
          sender_domain: z.string(),
          received_at: z.string(),
          message_id: z.string().nullable(),
          fitting: z.array(
            z
              .object({
                application_id: z.number().int(),
                vacancy_id: z.number().int(),
                title: z.string(),
                company: z.string()
              })
              .transform(({ application_id, vacancy_id, ...fitting }) => ({
                ...fitting,
                applicationId: application_id,
                vacancyId: vacancy_id
              }))
          )
        })
        .transform(({ job_mail_message_id, event_date, sender_domain, received_at, message_id, ...reply }) => ({
          ...reply,
          jobMailMessageId: job_mail_message_id,
          eventDate: event_date,
          senderDomain: sender_domain,
          receivedAt: received_at,
          messageId: message_id
        }))
    )
  })
  .transform(({ mail_replies, ...list }) => ({ ...list, mailReplies: mail_replies })) satisfies z.ZodType<unknown, IMailReplyList>;

/**
 * Validated replies tied to no single application
 */
export type MailReplyListType = z.infer<typeof mailReplyListSchema>;
