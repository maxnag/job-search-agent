'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { ApplicationEventErrorEnum } from '@/applications/application-event-error.enum';
import { localToday, validateApplicationEventForm } from '@/applications/application-event-form.validator';
import type { IApplicationEventState } from '@/applications/application-event-state.interface';
import type { IChannelState } from '@/applications/channel-state.interface';
import { MailReplyDecisionEnum } from '@/applications/mail-reply-decision.enum';
import { MailReplyErrorEnum } from '@/applications/mail-reply-error.enum';
import { validateMailReplyForm } from '@/applications/mail-reply-form.validator';
import type { IMailReplyState } from '@/applications/mail-reply-state.interface';
import { errorByAPICode, onAPIError } from '@/server/api-fallback.helper';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';

/**
 * Id of the application as the form sends it
 */
const applicationIdSchema = z.coerce.number().int().positive();

/**
 * Errors of a decision about a reply by the code the API refused it with
 *
 * @type {Readonly<Record<string, MailReplyErrorEnum>>}
 */
const MAIL_REPLY_ERRORS: Readonly<Record<string, MailReplyErrorEnum>> = {
  VACANCY_NOT_APPLIED: MailReplyErrorEnum.NOT_APPLIED,
  MAIL_REPLY_DECIDED: MailReplyErrorEnum.DECIDED
};

/**
 * Render anew everything that shows an application: the section, its card and the card of its vacancy
 *
 * @returns {void}
 */
function revalidateApplications(): void {
  revalidatePath('/[locale]/applications', 'layout');
  revalidatePath('/[locale]/vacancies', 'layout');
}

/**
 * Server Action of the form of a new status: checked as in the browser, then sent to the API, which adds it to the
 * history and takes the latest status by day as the current one
 *
 * @param {IApplicationEventState} previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<IApplicationEventState>}
 */
export async function addEventAction(previous: IApplicationEventState, form: FormData): Promise<IApplicationEventState> {
  const applicationId = applicationIdSchema.safeParse(form.get('application_id'));
  const checked = validateApplicationEventForm({ status: form.get('status'), at: form.get('at'), note: form.get('note') }, localToday());

  if (!applicationId.success) {
    return { errors: { form: ApplicationEventErrorEnum.FAILED }, saved: previous.saved };
  }

  if (!checked.ok) {
    return { errors: checked.errors, saved: previous.saved };
  }

  return onAPIError(
    { message: 'Application status not saved', applicationId: applicationId.data },
    (_error, requestId) => ({ errors: { form: ApplicationEventErrorEnum.FAILED }, saved: previous.saved, requestId }),
    async () => {
      await applicationsAPI.addEvent(applicationId.data, checked.fields);
      revalidateApplications();

      return { errors: {}, saved: previous.saved + 1 };
    }
  );
}

/**
 * Server Action of the channel of an application
 *
 * @param {IChannelState} _previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<IChannelState>}
 */
export async function setChannelAction(_previous: IChannelState, form: FormData): Promise<IChannelState> {
  const applicationId = applicationIdSchema.safeParse(form.get('application_id'));
  const channel = z.enum(ApplicationChannelEnum).safeParse(form.get('channel'));

  if (!applicationId.success || !channel.success) {
    return { failed: true };
  }

  return onAPIError<IChannelState>(
    { message: 'Application channel not saved', applicationId: applicationId.data },
    (_error, requestId) => ({ failed: true, requestId }),
    async () => {
      await applicationsAPI.setChannel(applicationId.data, channel.data);
      revalidateApplications();

      return { failed: false };
    }
  );
}

/**
 * Server Action of a decision about a reply tied to no single application: tie it to the application of a vacancy,
 * set it aside, or untie it from its application. Checked as in the browser, then sent to the API
 *
 * @param {IMailReplyState} _previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<IMailReplyState>}
 */
export async function decideMailReplyAction(_previous: IMailReplyState, form: FormData): Promise<IMailReplyState> {
  const checked = validateMailReplyForm({
    job_mail_message_id: form.get('job_mail_message_id'),
    decision: form.get('decision'),
    vacancy_id: form.get('vacancy_id') ?? undefined
  });

  if (!checked.ok) {
    return { error: checked.error };
  }

  const { fields } = checked;

  return onAPIError<IMailReplyState>(
    { message: 'Mail reply decision not saved', jobMailMessageId: fields.job_mail_message_id, decision: fields.decision },
    (error, requestId) => ({ error: errorByAPICode(MAIL_REPLY_ERRORS, error, MailReplyErrorEnum.FAILED), requestId }),
    async () => {
      if (fields.decision === MailReplyDecisionEnum.BIND) {
        await mailRepliesAPI.bind(fields.job_mail_message_id, { vacancy_id: fields.vacancy_id });
      } else if (fields.decision === MailReplyDecisionEnum.DISMISS) {
        await mailRepliesAPI.dismiss(fields.job_mail_message_id);
      } else {
        await mailRepliesAPI.unbind(fields.job_mail_message_id);
      }

      revalidateApplications();

      return {};
    }
  );
}
