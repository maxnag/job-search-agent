import type { Instrumentation } from 'next';

import { REQUEST_ID_HEADER } from '@job-agent/shared';

/**
 * Nothing to set up at start: the logger of the server starts with its first line
 *
 * @returns {void}
 */
export function register(): void {
  /** The hook Next requires; `onRequestError` is what this file is for */
}

/**
 * An error Next caught while rendering a page or running a Server Action or a route handler: one line, under the
 * request id of that request; the error keeps its digest
 *
 * @param {unknown} error
 * @param {Parameters<Instrumentation.onRequestError>[1]} request
 * @param {Parameters<Instrumentation.onRequestError>[2]} context
 *
 * @returns {Promise<void>}
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { requestLogger } = await import('./server/logger');
  const sent = request.headers[REQUEST_ID_HEADER];
  const failure = error instanceof Error ? error : new Error(String(error));

  requestLogger('NextRequest', typeof sent === 'string' ? sent : crypto.randomUUID()).error({
    err: failure,
    method: request.method,
    path: request.path,
    route: context.routePath,
    route_type: context.routeType
  });
};
