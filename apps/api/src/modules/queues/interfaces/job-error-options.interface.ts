/**
 * How the error a job throws is kept
 */
export interface IJobErrorOptions {
  /**
   * Whether an error of this project — its message starts with its code, a `CrawlError` too — keeps only its message
   * instead of the stack; an error of a library or the runtime always keeps its stack
   *
   * @var {boolean}
   */
  readonly messageOnly: boolean;
}
