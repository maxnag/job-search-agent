'use client';

import { useActionState, useOptimistic } from 'react';

import type { VacancyActionKindEnum } from '@job-agent/shared';

import { recordAction } from '@/app/[locale]/vacancies/actions';

import type { IVacancyActionState } from './vacancy-action-state.interface';

/**
 * The buttons of a vacancy as a form sees them
 */
interface IVacancyActionControl {
  /**
   * The choice shown — the pressed one at once, the stored one once the answer comes
   *
   * @var {VacancyActionKindEnum | null}
   */
  readonly optimistic: VacancyActionKindEnum | null;

  /**
   * The answer of the last press
   *
   * @var {IVacancyActionState}
   */
  readonly state: IVacancyActionState;

  /**
   * The action of the form: `vacancy_id`, `kind` and, for `applied`, `channel` and `profile_id`
   *
   * @var {(form: FormData) => void}
   */
  readonly formAction: (form: FormData) => void;

  /**
   * True while a press is sent
   *
   * @var {boolean}
   */
  readonly isPending: boolean;
}

/**
 * The owner's choice about a vacancy: a press shows at once and goes to the API through the Server Action; a failure
 * brings the stored choice back
 *
 * @param {VacancyActionKindEnum | null} current The choice the page was rendered with
 *
 * @returns {IVacancyActionControl}
 */
export function useVacancyAction(current: VacancyActionKindEnum | null): IVacancyActionControl {
  const [optimistic, setOptimistic] = useOptimistic(current);
  const [state, formAction, isPending] = useActionState(
    async (previous: IVacancyActionState, form: FormData): Promise<IVacancyActionState> => {
      setOptimistic(form.get('kind') as VacancyActionKindEnum);

      return recordAction(previous, form);
    },
    { kind: current, failed: false }
  );

  return { optimistic, state, formAction, isPending };
}
