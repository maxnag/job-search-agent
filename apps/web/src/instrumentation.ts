import type { Instrumentation } from 'next';

import { REQUEST_ID_HEADER, requestIdFrom } from '@job-agent/shared';

/**
 * `context` of an error Next reports
 *
 * @type {string}
 */
const NEXT_ERROR_CONTEXT = 'NextRequest';

/**
 * Nothing to set up at start: the logger of the server starts with its first line
 *
 * @returns {void}
 */
export function register(): void {
  /** The hook Next requires; `onRequestError` is what this file is for */
}

/**
 * An error Next caught while rendering a page or running a Server Action or a route handler: one line under the
 * request id of that request, with the route template, never the path
 *
 * @param {unknown} error
 * @param {Parameters<Instrumentation.onRequestError>[1]} request
 * @param {Parameters<Instrumentation.onRequestError>[2]} context
 *
 * @returns {Promise<void>}
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { requestLogger } = await import('./server/logger');
  const failure = error instanceof Error ? error : new Error(String(error));

  requestLogger(NEXT_ERROR_CONTEXT, requestIdFrom(request.headers[REQUEST_ID_HEADER])).error({
    message: failure.message,
    err: failure,
    http_request_method: request.method,
    http_route: context.routePath,
    next_route_type: context.routeType
  });
};
