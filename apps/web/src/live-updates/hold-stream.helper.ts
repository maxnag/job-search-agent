import { z } from 'zod';

import { UIChangeTopicEnum, UI_CHANGE_EVENT } from '@job-agent/shared';

import type { ILiveUpdateMessage } from './live-update-message.interface';
import { LIVE_UPDATES_RETRY_MS, LIVE_UPDATES_STREAM_PATH } from './live-updates.constants';

/**
 * Data of a change event: the topic that changed
 */
const changeEventSchema = z.object({ topic: z.enum(UIChangeTopicEnum) });

/**
 * The topic of a change event; undefined for data of an unknown shape
 *
 * @param {string} data
 *
 * @returns {UIChangeTopicEnum | undefined}
 */
export function topicOfEvent(data: string): UIChangeTopicEnum | undefined {
  let parsed: unknown;

  try {
    parsed = JSON.parse(data);
  } catch {
    return undefined;
  }

  return changeEventSchema.safeParse(parsed).data?.topic;
}

/**
 * Keep the stream of data changes open until the signal ends it, and tell each message. A lost connection the browser
 * opens again by itself; a refused one is opened again after `LIVE_UPDATES_RETRY_MS`. The loss is told once, until
 * the stream comes back; after it comes back, anything may have changed — that is told as a message without a topic
 *
 * @param {AbortSignal} signal
 * @param {(message: ILiveUpdateMessage) => void} tell
 *
 * @returns {Promise<void>} Resolved when the signal ends the stream; at once, without a stream, when it already did
 */
export function holdStream(signal: AbortSignal, tell: (message: ILiveUpdateMessage) => void): Promise<void> {
  return new Promise(resolve => {
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let lost = false;

    const open = (): void => {
      source = new EventSource(LIVE_UPDATES_STREAM_PATH);
      source.addEventListener('open', () => {
        if (lost) {
          lost = false;
          tell({});
        }
      });
      source.addEventListener(UI_CHANGE_EVENT, event => {
        const topic = topicOfEvent((event as MessageEvent<string>).data);

        if (topic) {
          tell({ topic });
        }
      });
      source.addEventListener('error', () => {
        if (source?.readyState === EventSource.CLOSED) {
          source.close();
          retry = setTimeout(open, LIVE_UPDATES_RETRY_MS);
        }

        if (!lost) {
          lost = true;
          tell({ streamLost: true });
        }
      });
    };

    if (signal.aborted) {
      resolve();

      return;
    }

    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(retry);
        source?.close();
        resolve();
      },
      { once: true }
    );
    open();
  });
}
