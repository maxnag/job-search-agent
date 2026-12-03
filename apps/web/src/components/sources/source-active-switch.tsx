'use client';

import { Switch, Text } from '@mantine/core';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { setSourceActiveAction } from '@/app/[locale]/sources/actions';

/**
 * Props of the switch of a source
 */
interface ISourceActiveSwitchProps {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Its name, read out with the switch
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Switched on now
   *
   * @var {boolean}
   */
  readonly isActive: boolean;
}

/**
 * The owner's switch of a source. While the change is on its way the switch shows it and waits; a failure brings it
 * back and is said under it
 *
 * @param {ISourceActiveSwitchProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SourceActiveSwitch({ sourceId, name, isActive }: Readonly<ISourceActiveSwitchProps>): React.JSX.Element {
  const t = useTranslations('sources.switch');
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  /**
   * Send the change
   *
   * @returns {void}
   */
  function toggle(): void {
    setFailed(false);
    startTransition(async () => {
      setFailed(!(await setSourceActiveAction(sourceId, !isActive)));
    });
  }

  return (
    <div>
      <Switch
        size="sm"
        color="teal"
        aria-label={t('label', { name })}
        checked={isPending ? !isActive : isActive}
        disabled={isPending}
        onChange={toggle}
      />
      {failed ? (
        <Text size="xs" c="red">
          {t('failed')}
        </Text>
      ) : null}
    </div>
  );
}
