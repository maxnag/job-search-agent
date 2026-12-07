'use client';

import { useEffect, useEffectEvent } from 'react';

import { usePathname } from '@/i18n/navigation';
import { holdStream } from '@/live-updates/hold-stream.helper';
import type { ILiveUpdateMessage } from '@/live-updates/live-update-message.interface';
import { LIVE_UPDATES_CHANNEL, LIVE_UPDATES_LOCK } from '@/live-updates/live-updates.constants';
import { pageShowsTopic } from '@/live-updates/page-topics.helper';
import { streamStateStore } from '@/live-updates/stream-state.store';
import { useGappedRefresh } from '@/live-updates/use-gapped-refresh';

/**
 * Refreshes the page when the data it shows changes, whoever changed it. One stream per browser, whatever the number
 * of tabs — a browser opens at most six connections to a site: the tabs compete for a lock, the one that holds it
 * keeps the stream and passes the changes on to the others; when it closes, the next tab takes the lock and the
 * stream. Renders nothing
 *
 * @returns {null}
 */
export function LiveUpdates(): null {
  const pathname = usePathname();
  const refresh = useGappedRefresh();
  const onMessage = useEffectEvent((message: ILiveUpdateMessage): void => {
    streamStateStore.setLost(message.streamLost === true);

    if (message.streamLost) {
      return;
    }

    if (!message.topic || pageShowsTopic(pathname, message.topic)) {
      refresh();
    }
  });

  useEffect(() => {
    const channel = new BroadcastChannel(LIVE_UPDATES_CHANNEL);
    const stop = new AbortController();

    channel.addEventListener('message', (event: MessageEvent<ILiveUpdateMessage>) => onMessage(event.data));

    navigator.locks
      .request(LIVE_UPDATES_LOCK, { signal: stop.signal }, () =>
        holdStream(stop.signal, message => {
          if (stop.signal.aborted) {
            return;
          }

          channel.postMessage(message);
          onMessage(message);
        })
      )
      .catch(() => undefined);

    return () => {
      stop.abort();
      channel.close();
    };
  }, []);

  return null;
}
