/**
 * How to send a request to the API
 */
export interface IRequestOptions {
  /**
   * HTTP method; GET unless given
   *
   * @var {'GET' | 'POST' | 'PUT' | 'PATCH'}
   */
  readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH';

  /**
   * Body, sent as JSON — or as `multipart/form-data` when it is a form
   *
   * @var {unknown}
   */
  readonly body?: unknown;

  /**
   * Limit of the request in milliseconds; `WEB_API_TIMEOUT_MS` unless given
   *
   * @var {number}
   */
  readonly timeoutMs?: number;

  /**
   * Signal that ends the request instead of `timeoutMs` — for a stream, which lives as long as its reader; the caller
   * limits the wait for the answer itself
   *
   * @var {AbortSignal}
   */
  readonly signal?: AbortSignal;

  /**
   * Statuses besides 2xx whose body is still an answer
   *
   * @var {readonly number[]}
   */
  readonly acceptedStatuses?: readonly number[];
}
