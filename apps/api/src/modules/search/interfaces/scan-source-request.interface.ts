/**
 * What to scan: a source of the `scan-source` job or of the `sources:scan` command
 */
export interface IScanSourceRequest {
  /**
   * Source to scan
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Scan a source switched off or stopped by the crawler — the owner asked for it by hand
   *
   * @var {boolean}
   */
  readonly force?: boolean;
}
