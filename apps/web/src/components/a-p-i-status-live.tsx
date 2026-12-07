'use client';

import { Badge } from '@mantine/core';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';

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
}

/**
 * The badge of the API state the server rendered, turned to "down" at once when the stream of data changes is lost —
 * the server badge is read only on a render. When the stream comes back, the page is refreshed and the server badge
 * returns
 *
 * @param {IAPIStatusLiveProps} props
 *
 * @returns {React.ReactNode}
 */
export function APIStatusLive({ children, compact = false }: Readonly<IAPIStatusLiveProps>): React.ReactNode {
  const lost = useSyncExternalStore(streamStateStore.subscribe, streamStateStore.isLost, () => false);
  const t = useTranslations('apiStatus');

  if (!lost) {
    return children;
  }

  return (
    <Badge color="red" variant="light" title={t('down')}>
      {compact ? t('short') : t('down')}
    </Badge>
  );
}
