import { z } from 'zod';

import { MailReplyDecisionEnum } from './mail-reply-decision.enum';
import { MailReplyErrorEnum } from './mail-reply-error.enum';

/**
 * A vacancy given by its ID: digits, with the `#` the buttons of the fitting applications show
 *
 * @type {RegExp}
 */
const VACANCY_ID_PATTERN = /^#?(\d+)$/;

/**
 * Longest link of a vacancy
 *
 * @type {number}
 */
const VACANCY_URL_MAX_LENGTH = 2000;

/**
 * The vacancy of a tie as the owner types it — its ID or its link — turned into what the API takes
 */
const vacancySchema = z
  .union([z.string(), z.number()])
  .transform(value => String(value).trim())
  .pipe(
    z.union([
      z
        .string()
        .regex(VACANCY_ID_PATTERN)
        .transform(text => ({ vacancy_id: +text.replace('#', '') }))
        .pipe(z.object({ vacancy_id: z.number().int().positive() })),
      z
        .string()
        .max(VACANCY_URL_MAX_LENGTH)
        .pipe(z.url({ protocol: /^https?$/ }))
        .transform(url => ({ url }))
    ])
  );

/**
 * A decision about a reply as the form sends it: the reply, the decision and, to tie it, the vacancy — by its ID or by
 * its link
 */
const mailReplyFormSchema = z.discriminatedUnion('decision', [
  z.object({
    job_mail_message_id: z.coerce.number().int().positive(),
    decision: z.literal(MailReplyDecisionEnum.BIND),
    vacancy: vacancySchema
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
 * Check a decision about a reply — in the browser before sending, and again in the Server Action. The vacancy of a tie
 * is its ID when it is digits (`#` allowed), its link when it is an http(s) URL
 *
 * @param {Readonly<Record<string, unknown>>} fields
 *
 * @returns {{ ok: true; fields: MailReplyFormType } | { ok: false; error: MailReplyErrorEnum }}
 */
export function validateMailReplyForm(
  fields: Readonly<Record<string, unknown>>
): { ok: true; fields: MailReplyFormType } | { ok: false; error: MailReplyErrorEnum } {
  const parsed = mailReplyFormSchema.safeParse(fields);

  if (parsed.success) {
    return { ok: true, fields: parsed.data };
  }

  return {
    ok: false,
    error: fields.decision === MailReplyDecisionEnum.BIND ? MailReplyErrorEnum.VACANCY_INVALID : MailReplyErrorEnum.FAILED
  };
}
