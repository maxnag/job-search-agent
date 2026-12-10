import { headers } from 'next/headers';
import { cache } from 'react';
import 'server-only';

import { REQUEST_ID_HEADER, requestIdFrom } from '@job-agent/shared';

/**
 * Request id of the request the server works on — the one the proxy gave a page or a Server Action; a route handler
 * the proxy does not see, or code outside a request, gets a new one. One value for the whole request: the API client
 * sends it on in `x-request-id`
 *
 * @returns {Promise<string>}
 */
export const currentRequestId = cache(async (): Promise<string> => {
  try {
    return requestIdFrom((await headers()).get(REQUEST_ID_HEADER));
  } catch {
    /** Outside a request `headers()` throws: the code starts a chain of its own */
    return crypto.randomUUID();
  }
});
