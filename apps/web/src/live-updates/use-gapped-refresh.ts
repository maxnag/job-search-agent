'use client';

import { useCallback, useEffect, useRef } from 'react';

import { useRouter } from '@/i18n/navigation';

import { LIVE_UPDATES_REFRESH_GAP_MS } from './live-updates.constants';

/**
 * State of the refreshes of a page between renders
 */
interface IRefreshState {
  /**
   * The gap after the last refresh, while it lasts
   *
   * @var {ReturnType<typeof setInterval> | undefined}
   */
  gap: ReturnType<typeof setInterval> | undefined;

  /**
   * A refresh was asked for within the gap
   *
   * @var {boolean}
   */
  pending: boolean;

  /**
   * A refresh was asked for while the tab was hidden
   *
   * @var {boolean}
   */
  stale: boolean;
}

/**
 * A refresh of the page from the server that runs at once and then at most once per `LIVE_UPDATES_REFRESH_GAP_MS`:
 * calls within the gap give one more refresh at its end. A hidden tab is refreshed when it is shown again
 *
 * @returns {() => void}
 */
export function useGappedRefresh(): () => void {
  const router = useRouter();
  const state = useRef<IRefreshState>({ gap: undefined, pending: false, stale: false });

  const refresh = useCallback((): void => {
    const current = state.current;

    if (document.hidden) {
      current.stale = true;

      return;
    }

    if (current.gap) {
      current.pending = true;

      return;
    }

    router.refresh();
    current.gap = setInterval(() => {
      if (current.pending && !document.hidden) {
        current.pending = false;
        router.refresh();

        return;
      }

      current.stale ||= current.pending;
      current.pending = false;
      clearInterval(current.gap);
      current.gap = undefined;
    }, LIVE_UPDATES_REFRESH_GAP_MS);
  }, [router]);

  useEffect(() => {
    const current = state.current;
    const onVisibilityChange = (): void => {
      if (!document.hidden && current.stale) {
        current.stale = false;
        refresh();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearInterval(current.gap);
      current.gap = undefined;
    };
  }, [refresh]);

  return refresh;
}
