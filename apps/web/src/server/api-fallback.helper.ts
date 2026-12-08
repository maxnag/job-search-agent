import 'server-only';

import { APIClientError } from './a-p-i-client.error';
import { serverLogger } from './logger';
import { currentRequestId } from './request-id';

/**
 * Run a request of a Server Action to the API. A failure of the API is a warning and the answer the form shows
 * instead; any other error is thrown on
 *
 * @param {Readonly<Record<string, unknown>>} warning `message` and the ids of the warning line; the codes are added
 * @param {(error: APIClientError, requestId: string) => TAnswer} fallback The answer to show; the request id lets the
 * owner find the failure in the logs
 * @param {() => Promise<TAnswer>} send
 *
 * @template TAnswer
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<TAnswer>}
 */
export async function onAPIError<TAnswer>(
  warning: Readonly<Record<string, unknown>>,
  fallback: (error: APIClientError, requestId: string) => TAnswer,
  send: () => Promise<TAnswer>
): Promise<TAnswer> {
  try {
    return await send();
  } catch (error) {
    if (error instanceof APIClientError) {
      (await serverLogger('ServerAction')).warn({ ...warning, code: error.code, apiCode: error.apiCode });

      return fallback(error, await currentRequestId());
    }

    throw error;
  }
}

/**
 * What a form says about a refusal of the API: the error its code maps to, else the general one
 *
 * @param {Readonly<Record<string, TError>>} errors Codes of the API and the errors of the form
 * @param {APIClientError} error
 * @param {TError} general
 *
 * @template TError
 *
 * @returns {TError}
 */
export function errorByAPICode<TError>(errors: Readonly<Record<string, TError>>, error: APIClientError, general: TError): TError {
  return (error.apiCode === undefined ? undefined : errors[error.apiCode]) ?? general;
}
