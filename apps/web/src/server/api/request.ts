import 'server-only';
import { z } from 'zod';

import { REQUEST_ID_HEADER } from '@job-agent/shared';

import { APIClientError } from '../a-p-i-client.error';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { webEnv } from '../env';
import { serverLogger } from '../logger';
import { currentRequestId } from '../request-id';
import type { IRequestOptions } from './request-options.interface';

/**
 * Status code of an answer the API gives for a record it does not have
 *
 * @type {number}
 */
export const NOT_FOUND = 404;

/**
 * The code of an error answer of the API — `{ code, message }` — if it has one
 */
const errorAnswerSchema = z.object({ code: z.string() });

/**
 * The body of a request as `fetch` sends it: a form as it is, anything else as JSON
 *
 * @param {unknown} body
 *
 * @returns {RequestInit}
 */
export function bodyOf(body: unknown): RequestInit {
  if (body === undefined) {
    return {};
  }

  if (body instanceof FormData) {
    return { body };
  }

  return { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

/**
 * Send a request to the API and give its answer as it is, whatever the status. Every answer is fresh — nothing is
 * cached. The request carries the request id of the page or the action it serves, so the API goes on with the same
 * chain; a `debug` line names it
 *
 * @param {string} path
 * @param {IRequestOptions} [options]
 *
 * @throws {APIClientError} `API_UNAVAILABLE` or `API_TIMEOUT`
 *
 * @returns {Promise<Response>}
 */
export async function requestRaw(path: string, options: IRequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, timeoutMs = webEnv.WEB_API_TIMEOUT_MS, signal = AbortSignal.timeout(timeoutMs) } = options;

  const requestId = await currentRequestId();
  const startedAt = performance.now();

  try {
    const init = bodyOf(body);
    const response = await fetch(new URL(path, webEnv.WEB_API_URL), {
      method,
      cache: 'no-store',
      signal,
      ...init,
      headers: { ...(init.headers as Record<string, string> | undefined), [REQUEST_ID_HEADER]: requestId }
    });

    (await serverLogger('APIClient')).debug({
      message: 'API answered',
      method,
      path,
      status: response.status,
      duration_ms: Math.round(performance.now() - startedAt)
    });

    return response;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new APIClientError(APIErrorCodeEnum.API_TIMEOUT, `The API did not answer ${path} in time`, error);
    }

    throw new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, `The API is not reachable for ${path}`, error);
  }
}

/**
 * Send a request to the API and parse its JSON answer by the schema
 *
 * @param {string} path
 * @param {z.ZodType<TAnswer>} schema
 * @param {IRequestOptions} [options]
 *
 * @template TAnswer
 *
 * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT`, `API_NOT_FOUND`, `API_ERROR` or `API_INVALID_ANSWER`
 *
 * @returns {Promise<TAnswer>}
 */
export async function requestJSON<TAnswer>(path: string, schema: z.ZodType<TAnswer>, options: IRequestOptions = {}): Promise<TAnswer> {
  const { acceptedStatuses = [] } = options;
  const response = await requestRaw(path, options);

  if (response.status === NOT_FOUND && !acceptedStatuses.includes(NOT_FOUND)) {
    throw new APIClientError(APIErrorCodeEnum.API_NOT_FOUND, `The API has nothing at ${path}`);
  }

  if (!response.ok && !acceptedStatuses.includes(response.status)) {
    const answer = errorAnswerSchema.safeParse(await response.json().catch(() => undefined));

    throw new APIClientError(
      APIErrorCodeEnum.API_ERROR,
      `The API answered ${path} with ${response.status}`,
      undefined,
      answer.success ? answer.data.code : undefined
    );
  }

  const parsed = schema.safeParse(await response.json().catch(() => undefined));

  if (!parsed.success) {
    throw new APIClientError(APIErrorCodeEnum.API_INVALID_ANSWER, `The API answered ${path} in an unknown shape`, parsed.error);
  }

  return parsed.data;
}

/**
 * The same as `requestJSON`, but a record the API does not have is undefined, not an error
 *
 * @param {string} path
 * @param {z.ZodType<TAnswer>} schema
 * @param {IRequestOptions} [options]
 *
 * @template TAnswer
 *
 * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT`, `API_ERROR` or `API_INVALID_ANSWER`
 *
 * @returns {Promise<TAnswer | undefined>}
 */
export async function requestOptional<TAnswer>(
  path: string,
  schema: z.ZodType<TAnswer>,
  options: IRequestOptions = {}
): Promise<TAnswer | undefined> {
  try {
    return await requestJSON(path, schema, options);
  } catch (error) {
    if (error instanceof APIClientError && error.code === APIErrorCodeEnum.API_NOT_FOUND) {
      return undefined;
    }

    throw error;
  }
}
