'use client';

import { Select } from '@mantine/core';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState } from 'react';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { setChannelAction } from '@/app/[locale]/applications/actions';
import { ErrorReference } from '@/components/error-reference';

/**
 * Props of the channel of an application
 */
interface IApplicationChannelSelectProps {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * The channel stored; null — not told
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;
}

/**
 * How an application was sent, changed in place: a choice is stored at once; a failure says so under the field
 *
 * @param {IApplicationChannelSelectProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplicationChannelSelect({ applicationId, channel }: Readonly<IApplicationChannelSelectProps>): React.JSX.Element {
  const t = useTranslations('applications.card');
  const tChannel = useTranslations('enums.channel');
  const [{ failed, requestId }, formAction, isPending] = useActionState(setChannelAction, { failed: false });

  return (
    <Select
      size="xs"
      w={200}
      aria-label={t('channel')}
      placeholder={t('channelUntold')}
      data={Object.values(ApplicationChannelEnum).map(value => ({ value, label: tChannel(value) }))}
      value={channel}
      allowDeselect={false}
      disabled={isPending}
      error={
        failed && !isPending ? (
          <>
            {t('channelFailed')}
            <ErrorReference requestId={requestId} />
          </>
        ) : undefined
      }
      onChange={value => {
        if (value === null) {
          return;
        }

        const form = new FormData();

        form.set('application_id', String(applicationId));
        form.set('channel', value);
        startTransition(() => formAction(form));
      }}
    />
  );
}
