import type { IAuditRecord } from './audit-record.interface.js';

/**
 * The audit table of the project, written by its own ORM or driver; the schema is the migration of the templates
 */
export interface IAuditStore {
  /**
   * Add a row; a row is never changed afterwards
   *
   * @param {IAuditRecord} record
   *
   * @returns {Promise<void>}
   */
  insert(record: IAuditRecord): Promise<void>;

  /**
   * Set `client_ip` to null in the rows that happened before a moment
   *
   * @param {Date} before
   *
   * @returns {Promise<number>} The number of rows changed
   */
  clearClientIPBefore(before: Date): Promise<number>;

  /**
   * Delete the rows of the given events that happened before a moment; with `except`, the rows of every other event
   *
   * @param {Date} before
   * @param {readonly string[]} events
   * @param {boolean} except
   *
   * @returns {Promise<number>} The number of rows deleted
   */
  deleteBefore(before: Date, events: readonly string[], except: boolean): Promise<number>;
}
