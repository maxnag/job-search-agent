/**
 * How a logging context of a chain is opened
 */
export interface IRequestContextOptions {
  /**
   * Request id of the chain — a new one when not given
   *
   * @var {string}
   */
  readonly requestId?: string;

  /**
   * Further fields every line of the context carries
   *
   * @var {Readonly<Record<string, unknown>>}
   */
  readonly bindings?: Readonly<Record<string, unknown>>;
}
