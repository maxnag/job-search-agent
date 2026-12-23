import type { Instrumentation } from 'next';

import { REQUEST_ID_HEADER, requestIdFrom } from '@job-agent/shared';

/**
 * `context` of an error Next reports
 *
 * @type {string}
 */
const NEXT_ERROR_CONTEXT = 'NextRequest';

/**
 * `NEXT_RUNTIME` of the server itself; Next also calls `register` in its edge runtime, which has no Node API
 *
 * @type {string}
 */
const NODE_RUNTIME = 'nodejs';

/**
 * Start the metrics of the server; the logger starts by itself with its first line
 *
 * @returns {Promise<void> | undefined}
 */
export function register(): Promise<void> | undefined {
  if (process.env.NEXT_RUNTIME === NODE_RUNTIME) {
    return import('./server/metrics').then(async ({ startWebMetrics }) => startWebMetrics());
  }

  return undefined;
}

/**
 * An error Next caught while rendering a page or running a Server Action or a route handler: one line under the
 * request id of that request, with the route template, never the path. The logger needs the Node API, so the edge
 * runtime logs nothing
 *
 * @param {unknown} error
 * @param {Parameters<Instrumentation.onRequestError>[1]} request
 * @param {Parameters<Instrumentation.onRequestError>[2]} context
 *
 * @returns {Promise<void>}
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== NODE_RUNTIME) {
    return;
  }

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
