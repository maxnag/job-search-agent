'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { ApplicationEventErrorEnum } from '@/applications/application-event-error.enum';
import { localToday, validateApplicationEventForm } from '@/applications/application-event-form.validator';
import type { IApplicationEventState } from '@/applications/application-event-state.interface';
import { addApplicationEvent, setApplicationChannel } from '@/server/a-p-i-client';
import { APIClientError } from '@/server/a-p-i-client.error';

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
  const applicationId = applicationIdSchema.safeParse(form.get('applicationId'));
  const checked = validateApplicationEventForm({ status: form.get('status'), at: form.get('at'), note: form.get('note') }, localToday());

  if (!applicationId.success) {
    return { errors: { form: ApplicationEventErrorEnum.FAILED }, saved: previous.saved };
  }

  if (!checked.ok) {
    return { errors: checked.errors, saved: previous.saved };
  }

  try {
    await addApplicationEvent(applicationId.data, checked.fields);
    revalidateApplications();

    return { errors: {}, saved: previous.saved + 1 };
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({
        message: 'Application status not saved',
        code: error.code,
        apiCode: error.apiCode,
        applicationId: applicationId.data
      });

      return { errors: { form: ApplicationEventErrorEnum.FAILED }, saved: previous.saved };
    }

    throw error;
  }
}

/**
 * Server Action of the channel of an application
 *
 * @param {boolean} _previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<boolean>} true when the channel was not saved
 */
export async function setChannelAction(_previous: boolean, form: FormData): Promise<boolean> {
  const applicationId = applicationIdSchema.safeParse(form.get('applicationId'));
  const channel = z.enum(ApplicationChannelEnum).safeParse(form.get('channel'));

  if (!applicationId.success || !channel.success) {
    return true;
  }

  try {
    await setApplicationChannel(applicationId.data, channel.data);
    revalidateApplications();

    return false;
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Application channel not saved', code: error.code, applicationId: applicationId.data });

      return true;
    }

    throw error;
  }
}
