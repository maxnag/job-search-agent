/**
 * How a chain of its own is opened
 */
export interface IRequestContextOptions {
  /**
   * Request id of the chain: the one a job carries; a new one when absent
   *
   * @var {string}
   */
  readonly requestId?: string;

  /**
   * Fields every line inside the chain carries, snake_case: `queue`, `job_id`
   *
   * @var {Readonly<Record<string, unknown>>}
   */
  readonly bindings?: Readonly<Record<string, unknown>>;
}
