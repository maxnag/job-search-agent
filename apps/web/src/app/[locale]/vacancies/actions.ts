'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { ApplyFormErrorEnum } from '@/vacancies/apply-form-error.enum';
import type { IApplyFormState } from '@/vacancies/apply-form-state.interface';
import type { IVacancyActionState } from '@/vacancies/vacancy-action-state.interface';

/**
 * Codes the API refuses to fill in a form with, and what the panel says
 *
 * @type {Readonly<Record<string, ApplyFormErrorEnum>>}
 */
const APPLY_FORM_ERRORS: Readonly<Record<string, ApplyFormErrorEnum>> = {
  APPLY_BROWSER_DISABLED: ApplyFormErrorEnum.DISABLED,
  APPLY_FORM_UNSUPPORTED: ApplyFormErrorEnum.UNSUPPORTED,
  APPLY_NO_CONTACTS: ApplyFormErrorEnum.NO_CONTACTS,
  APPLY_BROWSER_FAILED: ApplyFormErrorEnum.BROWSER_FAILED,
  APPLY_FORM_NOT_FOUND: ApplyFormErrorEnum.FORM_NOT_FOUND
};

/**
 * A request to fill in the form as the panel sends it
 */
const applyFormSchema = z
  .object({
    vacancy_id: z.coerce.number().int().positive(),
    profile_id: z.coerce.number().int().positive()
  })
  .transform(request => ({ vacancyId: request.vacancy_id, profileId: request.profile_id }));

/**
 * A press as the form sends it; `applied` may carry the channel and the profile chosen in its window — an empty value
 * is none
 */
const pressSchema = z
  .object({
    vacancy_id: z.coerce.number().int().positive(),
    kind: z.enum(VacancyActionKindEnum),
    channel: z.preprocess(value => value || undefined, z.enum(ApplicationChannelEnum).optional()),
    profile_id: z.preprocess(value => value || undefined, z.coerce.number().int().positive().optional())
  })
  .transform(({ vacancy_id, profile_id, ...press }) => ({ ...press, vacancyId: vacancy_id, profileId: profile_id }));

/**
 * Server Action of the buttons of a vacancy: the press goes to the API, which stores it as a Telegram button does and
 * ticks it under the Telegram messages of the vacancy; `applied` opens the application. The list, the card and the
 * applications render anew with the choice. A failure leaves the choice as it was and says so
 *
 * @param {IVacancyActionState} previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<IVacancyActionState>}
 */
export async function recordAction(previous: IVacancyActionState, form: FormData): Promise<IVacancyActionState> {
  const press = pressSchema.safeParse({
    vacancy_id: form.get('vacancy_id'),
    kind: form.get('kind'),
    channel: form.get('channel'),
    profile_id: form.get('profile_id')
  });

  if (!press.success) {
    return { kind: previous.kind, failed: true };
  }

  try {
    const { vacancyId, kind, channel, profileId } = press.data;
    const answer = await vacanciesAPI.recordAction(vacancyId, { kind, channel, profileId });

    revalidatePath('/[locale]/vacancies', 'layout');
    revalidatePath('/[locale]/applications', 'layout');

    return { kind: answer.kind, failed: false };
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Vacancy action not saved', code: error.code, vacancyId: press.data.vacancyId });

      return { kind: previous.kind, failed: true };
    }

    throw error;
  }
}

/**
 * Server Action of the button that fills in the application form: the API opens the form in the browser of its machine
 * and types in the contacts and the file of the resume of the profile. Nothing is stored — the owner sends the form,
 * then presses *Applied*
 *
 * @param {IApplyFormState} _previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<IApplyFormState>}
 */
export async function fillApplyFormAction(_previous: IApplyFormState, form: FormData): Promise<IApplyFormState> {
  const request = applyFormSchema.safeParse({ vacancy_id: form.get('vacancy_id'), profile_id: form.get('profile_id') });

  if (!request.success) {
    return { answer: null, error: ApplyFormErrorEnum.FAILED };
  }

  try {
    const { vacancyId, profileId } = request.data;

    return { answer: await vacanciesAPI.fillApplyForm(vacancyId, profileId), error: null };
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Apply form not filled', code: error.code, apiCode: error.apiCode, vacancyId: request.data.vacancyId });

      return { answer: null, error: applyFormError(error) };
    }

    throw error;
  }
}

/**
 * What the panel says about a refused request: the API has no resume file of the profile (404), or the code it refused
 * with
 *
 * @param {APIClientError} error
 *
 * @returns {ApplyFormErrorEnum}
 */
function applyFormError(error: APIClientError): ApplyFormErrorEnum {
  if (error.code === APIErrorCodeEnum.API_NOT_FOUND) {
    return ApplyFormErrorEnum.NO_RESUME;
  }

  return (error.apiCode === undefined ? undefined : APPLY_FORM_ERRORS[error.apiCode]) ?? ApplyFormErrorEnum.FAILED;
}
