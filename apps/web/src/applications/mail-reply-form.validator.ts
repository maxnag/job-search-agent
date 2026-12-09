import { z } from 'zod';

import { MailReplyDecisionEnum } from './mail-reply-decision.enum';
import { MailReplyErrorEnum } from './mail-reply-error.enum';

/**
 * A decision about a reply as the form sends it: the reply, the decision and, to tie it, the vacancy
 */
const mailReplyFormSchema = z.discriminatedUnion('decision', [
  z.object({
    job_mail_message_id: z.coerce.number().int().positive(),
    decision: z.literal(MailReplyDecisionEnum.BIND),
    vacancy_id: z.coerce.number().int().positive()
  }),
  z.object({
    job_mail_message_id: z.coerce.number().int().positive(),
    decision: z.enum([MailReplyDecisionEnum.DISMISS, MailReplyDecisionEnum.UNBIND])
  })
]);

/**
 * Checked decision about a reply
 */
export type MailReplyFormType = z.output<typeof mailReplyFormSchema>;

/**
 * Check a decision about a reply — in the browser before sending, and again in the Server Action
 *
 * @param {Readonly<Record<string, unknown>>} fields
 *
 * @returns {{ ok: true; fields: MailReplyFormType } | { ok: false; error: MailReplyErrorEnum }}
 */
export function validateMailReplyForm(
  fields: Readonly<Record<string, unknown>>
): { ok: true; fields: MailReplyFormType } | { ok: false; error: MailReplyErrorEnum } {
  const parsed = mailReplyFormSchema.safeParse({ ...fields, vacancy_id: fields.vacancy_id === '' ? undefined : fields.vacancy_id });

  if (parsed.success) {
    return { ok: true, fields: parsed.data };
  }

  return {
    ok: false,
    error: fields.decision === MailReplyDecisionEnum.BIND ? MailReplyErrorEnum.VACANCY_ID_INVALID : MailReplyErrorEnum.FAILED
  };
}
