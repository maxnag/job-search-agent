import type { IAuditEvent } from './audit-event.interface.js';

/**
 * A row of the audit table: the event, when it happened and the chain it belongs to
 */
export interface IAuditRecord extends IAuditEvent {
  /**
   * Id of the row, a UUID
   *
   * @var {string}
   */
  readonly id: string;

  /**
   * When the event happened
   *
   * @var {Date}
   */
  readonly occurredAt: Date;

  /**
   * Request id of the chain of the event: the way from the row to its log lines
   *
   * @var {string}
   */
  readonly requestId?: string;
}
