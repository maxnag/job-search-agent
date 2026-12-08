'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { ApplicationEventErrorEnum } from '@/applications/application-event-error.enum';
import { localToday, validateApplicationEventForm } from '@/applications/application-event-form.validator';
import type { IApplicationEventState } from '@/applications/application-event-state.interface';
import type { IChannelState } from '@/applications/channel-state.interface';
import { onAPIError } from '@/server/api-fallback.helper';
import { applicationsAPI } from '@/server/api/applications.a-p-i';

/**
 * Id of the application as the form sends it
 */
const applicationIdSchema = z.coerce.number().int().positive();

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
