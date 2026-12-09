'use client';

import { Button, Group, Modal, Radio, Select, Stack, Text } from '@mantine/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ApplicationChannelEnum } from '@job-agent/shared';

import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';

import { SimilarApplications } from './similar-applications';

/**
 * The value of the choice «do not remember»
 *
 * @type {string}
 */
const UNTOLD = 'untold';

/**
 * The choices of the window: the channels, then «do not remember»
 *
 * @type {readonly string[]}
 */
const CHOICES: readonly string[] = [...Object.values(ApplicationChannelEnum), UNTOLD];

/**
 * A profile the application may go with
 */
interface IAppliedProfile {
  /**
   * Profile id
   *
   * @var {number}
   */
  readonly profileId: number;

  /**
   * Profile
   *
   * @var {string}
   */
  readonly profile: string;
}

/**
 * What the window hands back: the channel and the profile, each optional
 */
interface IAppliedChoice {
  /**
   * How the application was sent
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;

  /**
   * Profile whose resume went with it
   *
   * @var {number | null}
   */
  readonly profileId: number | null;
}

/**
 * Props of the window of *Applied*
 */
interface IAppliedModalProps {
  /**
   * The window is open
   *
   * @var {boolean}
   */
  readonly opened: boolean;

  /**
   * Profiles that fit the vacancy, the best first; a choice is offered only when there are several
   *
   * @var {readonly IAppliedProfile[]}
   */
  readonly profiles: readonly IAppliedProfile[];

  /**
   * The channel the code expects for the vacancy — chosen when the window opens
   *
   * @var {ApplicationChannelEnum}
   */
  readonly suggested: ApplicationChannelEnum;

  /**
   * Applications to other vacancies that may be the same position — shown above the choice, *Save* stays as it is
   *
   * @var {VacancyCardType['similarApplications']}
   */
  readonly similar: VacancyCardType['similarApplications'];

  /**
   * The request came from a phone: the window takes the whole screen
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * Close without storing anything
   *
   * @var {() => void}
   */
  readonly onClose: () => void;

  /**
   * Store *Applied* with what was chosen
   *
   * @var {(choice: IAppliedChoice) => void}
   */
  readonly onSubmit: (choice: IAppliedChoice) => void;
}

/**
 * The window *Applied* opens when the vacancy has no application yet: how the application was sent — every channel
 * shown at once with a hint, the one the code expects for the vacancy already chosen, «do not remember» leaves it
 * untold — and, when several profiles fit, which one went with it. Applications to other vacancies that may be the same
 * position are listed on top with their links. Closing it stores nothing
 *
 * @param {IAppliedModalProps} props
 *
 * @returns {React.JSX.Element}
 */
export function AppliedModal({
  opened,
  profiles,
  suggested,
  similar,
  phone,
  onClose,
  onSubmit
}: Readonly<IAppliedModalProps>): React.JSX.Element {
  const t = useTranslations('applications.applied');
  const tChannel = useTranslations('enums.channel');
  const [channel, setChannel] = useState<string>(suggested);
  const [profileId, setProfileId] = useState<string | null>(profiles[0] ? String(profiles[0].profileId) : null);

  return (
    <Modal opened={opened} onClose={onClose} title={t('title')} fullScreen={phone} centered>
      <Stack gap="md">
        <SimilarApplications applications={similar} />
        <Text size="sm" c="dimmed">
          {t('hint')}
        </Text>
        <Radio.Group label={t('channel')} value={channel} onChange={setChannel}>
          <Stack gap="xs" mt="xs">
            {CHOICES.map(value => (
              <Radio.Card key={value} value={value} radius="md" p="sm">
                <Group gap="sm" wrap="nowrap" align="flex-start">
                  <Radio.Indicator mt={2} />
                  <Stack gap={0}>
                    <Text size="sm" fw={500}>
                      {value === UNTOLD ? t('untold') : tChannel(value as ApplicationChannelEnum)}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {t(`hints.${value as ApplicationChannelEnum | typeof UNTOLD}`)}
                    </Text>
                  </Stack>
                </Group>
              </Radio.Card>
            ))}
          </Stack>
        </Radio.Group>
        {profiles.length > 1 ? (
          <Select
            label={t('profile')}
            data={profiles.map(profile => ({ value: String(profile.profileId), label: profile.profile }))}
            value={profileId}
            onChange={setProfileId}
            allowDeselect={false}
          />
        ) : null}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            color="teal"
            onClick={() =>
              onSubmit({
                channel: channel === UNTOLD ? null : (channel as ApplicationChannelEnum),
                profileId: profiles.length > 1 && profileId ? +profileId : null
              })
            }>
            {t('save')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
