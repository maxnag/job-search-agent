'use client';

import { ActionIcon, Group, Tooltip } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

import { VacancyActionKindEnum } from '@job-agent/shared';

import { ErrorReference } from '@/components/error-reference';
import { useVacancyAction } from '@/vacancies/use-vacancy-action';
import { CHOSEN_BORDER, UNCHOSEN_BORDER, VACANCY_ACTION_BUTTONS } from '@/vacancies/vacancy-action-buttons.constants';

/**
 * Choices a row offers — *Applied* asks how it was sent, so it stays on the card
 *
 * @type {ReadonlySet<VacancyActionKindEnum>}
 */
const ROW_KINDS: ReadonlySet<VacancyActionKindEnum> = new Set([VacancyActionKindEnum.INTERESTED, VacancyActionKindEnum.SKIPPED]);

/**
 * Props of the buttons of a row
 */
interface IVacancyRowActionsProps {
  /**
   * The vacancy
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * The latest choice about it, if any
   *
   * @var {VacancyActionKindEnum | null}
   */
  readonly current: VacancyActionKindEnum | null;
}

/**
 * Interested / Skip of a vacancy in a row of the table — the same Server Action as the buttons of its card. The latest
 * choice carries a red border, at once on a press. While the press is stored both buttons are disabled and the pressed
 * one spins, so quick presses on a slow connection send one request. If the API fails, the border goes back and a red
 * mark says the choice was not saved. The list renders anew with the choice — a skipped vacancy leaves a list that
 * does not show skipped ones
 *
 * @param {IVacancyRowActionsProps} props
 *
 * @returns {React.JSX.Element}
 */
export function VacancyRowActions({ vacancyId, current }: Readonly<IVacancyRowActionsProps>): React.JSX.Element {
  const t = useTranslations('vacancies.actions');
  const tEnums = useTranslations('enums.action');
  const { optimistic, state, formAction, isPending } = useVacancyAction(current);

  return (
    <form action={formAction}>
      <input type="hidden" name="vacancy_id" value={vacancyId} />
      <Group gap={6} wrap="nowrap">
        {VACANCY_ACTION_BUTTONS.filter(({ kind }) => ROW_KINDS.has(kind)).map(({ kind, icon: Icon, color }) => (
          <Tooltip key={kind} label={tEnums(kind)} withArrow>
            <ActionIcon
              type="submit"
              name="kind"
              value={kind}
              color={color}
              variant="light"
              style={{ border: optimistic === kind ? CHOSEN_BORDER : UNCHOSEN_BORDER }}
              aria-label={tEnums(kind)}
              aria-pressed={optimistic === kind}
              loading={isPending && optimistic === kind}
              disabled={isPending}>
              <Icon size={16} />
            </ActionIcon>
          </Tooltip>
        ))}
        {state.failed && !isPending ? (
          <Tooltip
            label={
              <>
                {t('failed')}
                <ErrorReference requestId={state.requestId} />
              </>
            }
            withArrow
            multiline
            w={240}>
            <IconAlertTriangle size={18} color="var(--mantine-color-red-filled)" aria-label={t('failed')} />
          </Tooltip>
        ) : null}
      </Group>
    </form>
  );
}
