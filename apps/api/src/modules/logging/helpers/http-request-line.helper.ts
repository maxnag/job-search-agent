import type { IncomingMessage, ServerResponse } from 'node:http';

import { HttpStatus } from '@nestjs/common';
import type { Request } from 'express';

import { HTTP_CONTEXT, LogLevelEnum, REQUEST_ID_HEADER, UNMATCHED_ROUTE, requestIdFrom } from '@job-agent/shared';

/**
 * Field of the request line that holds its duration
 *
 * @type {string}
 */
export const DURATION_KEY = 'duration_ms';

/**
 * Key of `route.methods` of an Express route that takes every method
 *
 * @type {string}
 */
const ALL_METHODS = '_all';

/**
 * Route template of a request: the prefix of the router it went through and the path of the route that answered it.
 * A handler of a controller is an Express route of one method; when no handler matched, `request.route` holds a
 * catch-all of a middleware or of the global prefix, a route of every method: then `unmatched`. A handler of `@All()`
 * counts as unmatched too
 *
 * @param {IncomingMessage} request
 *
 * @returns {string}
 */
function routeOf(request: IncomingMessage): string {
  const { baseUrl } = request as Partial<Pick<Request, 'baseUrl'>>;
  const { route } = request as { route?: { path?: unknown; methods?: Record<string, unknown> } };
  const methods = Object.keys(route?.methods ?? {});

  if (typeof route?.path !== 'string' || methods.length !== 1 || methods[0] === ALL_METHODS) {
    return UNMATCHED_ROUTE;
  }

  return `${baseUrl ?? ''}${route.path}`;
}

/**
 * The fields of a request line, flat: method, route template, status and duration, nothing of the request itself
 *
 * @param {IncomingMessage} request
 * @param {ServerResponse} response
 * @param {unknown} durationMs
 *
 * @returns {Record<string, unknown>}
 */
export function requestLine(request: IncomingMessage, response: ServerResponse, durationMs: unknown): Record<string, unknown> {
  return {
    context: HTTP_CONTEXT,
    http_request_method: request.method,
    http_route: routeOf(request),
    http_response_status_code: response.statusCode,
    [DURATION_KEY]: durationMs
  };
}

/**
 * Message of a request line: `GET /orders/:id 200`
 *
 * @param {IncomingMessage} request
 * @param {ServerResponse} response
 *
 * @returns {string}
 */
export function requestMessage(request: IncomingMessage, response: ServerResponse): string {
  return `${request.method ?? ''} ${routeOf(request)} ${response.statusCode}`;
}

/**
 * Level of a request line, by who has to act: unavailability and rate limits are handled (`warn`), any other 5xx is a
 * failure (`error`), the rest is an ordinary event (`info`)
 *
 * @param {IncomingMessage} _request
 * @param {ServerResponse} response
 * @param {Error} error
 *
 * @returns {LogLevelEnum}
 */
export function requestLevel(_request: IncomingMessage, response: ServerResponse, error?: Error): LogLevelEnum {
  const status = response.statusCode;

  if (status === +HttpStatus.TOO_MANY_REQUESTS || status === +HttpStatus.SERVICE_UNAVAILABLE) {
    return LogLevelEnum.WARN;
  }

  if (error !== undefined || status >= +HttpStatus.INTERNAL_SERVER_ERROR) {
    return LogLevelEnum.ERROR;
  }

  return LogLevelEnum.INFO;
}

/**
 * Request id of a request: the UUID the caller sent, or a new one; the response carries it back
 *
 * @param {IncomingMessage} request
 * @param {ServerResponse} response
 *
 * @returns {string}
 */
export function assignRequestId(request: IncomingMessage, response: ServerResponse): string {
  const requestId = requestIdFrom(request.headers[REQUEST_ID_HEADER]);

  response.setHeader(REQUEST_ID_HEADER, requestId);

  return requestId;
}

/**
 * Whether a request writes no line: its path, without the query, is one of the given paths or lies under one
 *
 * @param {string | undefined} url
 * @param {readonly string[]} unloggedPaths
 *
 * @returns {boolean}
 */
export function isUnlogged(url: string | undefined, unloggedPaths: readonly string[]): boolean {
  const [path = ''] = (url ?? '').split('?', 1);

  return unloggedPaths.some(unlogged => path === unlogged || path.startsWith(`${unlogged}/`));
}
