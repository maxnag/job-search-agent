'use client';

import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { IconSend, IconStar, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useOptimistic, useState } from 'react';

import { type ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { recordAction } from '@/app/[locale]/vacancies/actions';
import type { IVacancyActionState } from '@/vacancies/vacancy-action-state.interface';

import { AppliedModal } from './applied-modal';

/**
 * The buttons in the order of the Telegram card, each with its icon and colour
 *
 * @type {readonly { kind: VacancyActionKindEnum, icon: typeof IconStar, color: string }[]}
 */
const BUTTONS: readonly { kind: VacancyActionKindEnum; icon: typeof IconStar; color: string }[] = [
  { kind: VacancyActionKindEnum.INTERESTED, icon: IconStar, color: 'blue' },
  { kind: VacancyActionKindEnum.SKIPPED, icon: IconX, color: 'gray' },
  { kind: VacancyActionKindEnum.APPLIED, icon: IconSend, color: 'teal' }
];

/**
 * Border of the latest choice — red, so it catches the eye in either theme
 *
 * @type {string}
 */
const CHOSEN_BORDER = '2px solid var(--mantine-color-red-filled)';

/**
 * Props of the buttons of a vacancy
 */
interface IVacancyActionsProps {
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

  /**
   * The vacancy has an application — *Applied* opens no window
   *
   * @var {boolean}
   */
  readonly hasApplication: boolean;

  /**
   * Profiles that fit the vacancy, best first
   *
   * @var {readonly { profileId: number, profile: string }[]}
   */
  readonly profiles: readonly { readonly profileId: number; readonly profile: string }[];

  /**
   * The channel the code expects for the vacancy
   *
   * @var {ApplicationChannelEnum}
   */
  readonly suggested: ApplicationChannelEnum;

  /**
   * The request came from a phone
   *
   * @var {boolean}
   */
  readonly phone: boolean;
}

/**
 * Interested / Skip / Applied of a vacancy — the same choice as the buttons under its Telegram card. The latest
 * choice carries a red border, at once on a press (optimistic) while the Server Action stores it; if the API
 * fails, the border goes back and a note says the choice was not saved. A press on the choice already made stores
 * nothing new. *Applied* on a vacancy without an application first asks in a window how it was sent and with which
 * profile
 *
 * @param {IVacancyActionsProps} props
 *
 * @returns {React.JSX.Element}
 */
export function VacancyActions({
  vacancyId,
  current,
  hasApplication,
  profiles,
  suggested,
  phone
}: Readonly<IVacancyActionsProps>): React.JSX.Element {
  const t = useTranslations('vacancies.actions');
  const tEnums = useTranslations('enums.action');
  const [optimistic, setOptimistic] = useOptimistic(current);
  const [state, formAction, isPending] = useActionState(
    async (previous: IVacancyActionState, form: FormData): Promise<IVacancyActionState> => {
      setOptimistic(form.get('kind') as VacancyActionKindEnum);

      return recordAction(previous, form);
    },
    { kind: current, failed: false }
  );
  const [appliedOpened, setAppliedOpened] = useState(false);

  /**
   * Store *Applied* with the channel and the profile chosen in its window
   *
   * @param {{ channel: string | null, profileId: number | null }} choice
   * @param choice.channel
   * @param choice.profileId
   *
   * @returns {void}
   */
  const submitApplied = (choice: { readonly channel: string | null; readonly profileId: number | null }): void => {
    const form = new FormData();

    form.set('vacancy_id', String(vacancyId));
    form.set('kind', VacancyActionKindEnum.APPLIED);
    form.set('channel', choice.channel ?? '');
    form.set('profile_id', choice.profileId === null ? '' : String(choice.profileId));
    setAppliedOpened(false);
    startTransition(() => formAction(form));
  };

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        {t('label')}
      </Text>
      <form action={formAction}>
        <input type="hidden" name="vacancy_id" value={vacancyId} />
        <Group gap="xs">
          {BUTTONS.map(({ kind, icon: Icon, color }) => {
            const asks = kind === VacancyActionKindEnum.APPLIED && !hasApplication;

            return (
              <Button
                key={kind}
                type={asks ? 'button' : 'submit'}
                name="kind"
                value={kind}
                onClick={asks ? () => setAppliedOpened(true) : undefined}
                color={color}
                variant="light"
                style={{ border: optimistic === kind ? CHOSEN_BORDER : '2px solid transparent' }}
                leftSection={<Icon size={16} />}
                aria-pressed={optimistic === kind}
                disabled={isPending}>
                {tEnums(kind)}
              </Button>
            );
          })}
        </Group>
      </form>
      <AppliedModal
        key={String(appliedOpened)}
        opened={appliedOpened}
        profiles={profiles}
        suggested={suggested}
        phone={phone}
        onClose={() => setAppliedOpened(false)}
        onSubmit={submitApplied}
      />
      {state.failed && !isPending ? (
        <Alert color="red" variant="light" p="xs">
          {t('failed')}
        </Alert>
      ) : null}
    </Stack>
  );
}
