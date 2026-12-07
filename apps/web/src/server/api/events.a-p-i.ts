import 'server-only';

import { APIClientError } from '../a-p-i-client.error';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { webEnv } from '../env';
import { requestRaw } from './request';

/**
 * The stream of data changes of the API
 */
export const eventsAPI = {
  /**
   * Open the stream of server-sent events. The answer must come within `WEB_API_TIMEOUT_MS`; the stream itself then
   * lives until the signal ends it — the browser has gone
   *
   * @param {AbortSignal} signal
   *
   * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT` or `API_ERROR`
   *
   * @returns {Promise<ReadableStream<Uint8Array>>}
   */
  stream: async (signal: AbortSignal): Promise<ReadableStream<Uint8Array>> => {
    const answered = new AbortController();
    const timer = setTimeout(
      () => answered.abort(new DOMException('The API did not answer the stream in time', 'TimeoutError')),
      webEnv.WEB_API_TIMEOUT_MS
    );

    try {
      const response = await requestRaw('/api/events', { signal: AbortSignal.any([signal, answered.signal]) });

      if (!response.ok || !response.body) {
        await response.body?.cancel();

        throw new APIClientError(APIErrorCodeEnum.API_ERROR, `The API answered /api/events with ${response.status}`);
      }

      return response.body;
    } finally {
      clearTimeout(timer);
    }
  }
};
