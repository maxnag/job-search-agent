'use client';

import { Badge } from '@mantine/core';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';

import { APIStatusTooltip } from '@/components/a-p-i-status-tooltip';
import { streamStateStore } from '@/live-updates/stream-state.store';

/**
 * Props of the live badge of the API state
 */
interface IAPIStatusLiveProps {
  /**
   * The badge the server rendered
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;

  /**
   * Show only the word API, its color telling the state
   *
   * @var {boolean}
   */
  readonly compact?: boolean;

  /**
   * Version of the web UI, shown in the tooltip of the "down" badge
   *
   * @var {string}
   */
  readonly webVersion: string;
}

/**
 * The badge of the API state the server rendered, turned to "down" at once when the stream of data changes is lost —
 * the server badge is read only on a render; its tooltip then knows only the version of the UI. When the stream comes
 * back, the page is refreshed and the server badge returns
 *
 * @param {IAPIStatusLiveProps} props
 *
 * @returns {React.ReactNode}
 */
export function APIStatusLive(props: Readonly<IAPIStatusLiveProps>): React.ReactNode {
  const { children, compact = false, webVersion } = props;
  const lost = useSyncExternalStore(streamStateStore.subscribe, streamStateStore.isLost, () => false);
  const t = useTranslations('apiStatus');

  if (!lost) {
    return children;
  }

  const lines = [compact ? t('down') : undefined, t('uiVersion', { version: webVersion })].filter(line => line !== undefined);

  return (
    <APIStatusTooltip lines={lines}>
      <Badge color="red" variant="light">
        {compact ? t('short') : t('down')}
      </Badge>
    </APIStatusTooltip>
  );
}
