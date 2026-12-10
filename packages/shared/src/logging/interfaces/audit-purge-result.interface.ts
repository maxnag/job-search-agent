/**
 * What a purge of the audit table did
 */
export interface IAuditPurgeResult {
  /**
   * Rows whose `client_ip` was set to null
   *
   * @var {number}
   */
  readonly clientIPCleared: number;

  /**
   * Rows deleted
   *
   * @var {number}
   */
  readonly deleted: number;
}
