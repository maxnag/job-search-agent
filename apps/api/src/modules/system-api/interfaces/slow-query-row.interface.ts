/**
 * A statement Postgres keeps the statistics of
 */
export interface ISlowQueryRow {
  /**
   * Text with `$1` in place of every value
   *
   * @var {string}
   */
  readonly query: string;

  /**
   * How many times it ran
   *
   * @var {number}
   */
  readonly calls: number;

  /**
   * Average duration
   *
   * @var {number}
   */
  readonly meanMs: number;

  /**
   * Longest duration
   *
   * @var {number}
   */
  readonly maxMs: number;

  /**
   * Duration of all its runs together
   *
   * @var {number}
   */
  readonly totalMs: number;
}
