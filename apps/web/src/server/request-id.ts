import { headers } from 'next/headers';
import { cache } from 'react';
import 'server-only';

import { REQUEST_ID_HEADER } from '@job-agent/shared';

/**
 * A request id as the proxy gives it: a UUID, nothing else
 *
 * @type {RegExp}
 */
const REQUEST_ID_FORMAT = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/**
 * Request id of the request the server works on — the one the proxy gave a page or a Server Action; a route handler,
 * which the proxy does not see, or code outside a request gets a new one. One value for the whole request
 *
 * @returns {Promise<string>}
 */
export const currentRequestId = cache(async (): Promise<string> => {
  try {
    const requestId = (await headers()).get(REQUEST_ID_HEADER);

    if (requestId !== null && REQUEST_ID_FORMAT.test(requestId)) {
      return requestId;
    }
  } catch {
    /** Outside a request `headers()` throws: the code starts a chain of its own */
  }

  return crypto.randomUUID();
});
