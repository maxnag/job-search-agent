/**
 * Who asked for an extraction
 */
export interface IExtractionOrigin {
  /**
   * The source that listed the vacancy — another one than the vacancy's own when the vacancy was known before
   *
   * @var {number | undefined}
   */
  readonly sourceId?: number;

  /**
   * Extract although the source is switched off — the owner asked for it by hand
   *
   * @var {boolean | undefined}
   */
  readonly force?: boolean;
}
