'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import type { IVacancyActionState } from '@/vacancies/vacancy-action-state.interface';

/**
 * A press as the form sends it; `applied` may carry the channel and the profile chosen in its window — an empty value
 * is none
 */
const pressSchema = z.object({
  vacancyId: z.coerce.number().int().positive(),
  kind: z.enum(VacancyActionKindEnum),
  channel: z.preprocess(value => value || undefined, z.enum(ApplicationChannelEnum).optional()),
  profileId: z.preprocess(value => value || undefined, z.coerce.number().int().positive().optional())
});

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
    vacancyId: form.get('vacancyId'),
    kind: form.get('kind'),
    channel: form.get('channel'),
    profileId: form.get('profileId')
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
