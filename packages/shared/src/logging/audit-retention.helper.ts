import type { IAuditPurgeResult } from './interfaces/audit-purge-result.interface.js';
import type { IAuditRetention } from './interfaces/audit-retention.interface.js';
import type { IAuditStore } from './interfaces/audit-store.interface.js';

/**
 * Milliseconds in a day
 *
 * @type {number}
 */
const DAY_MS = 86_400_000;

/**
 * Days kept of the audit rows the standard sets; purchases and consents get days of the project in `eventDays`
 *
 * @type {Readonly<Pick<IAuditRetention, 'defaultDays' | 'clientIPDays'>>}
 */
export const AUDIT_RETENTION_DEFAULTS: Readonly<Pick<IAuditRetention, 'defaultDays' | 'clientIPDays'>> = {
  defaultDays: 365,
  clientIPDays: 90
};

/**
 * The moment a number of days before now
 *
 * @param {Date} now
 * @param {number} days
 *
 * @returns {Date}
 */
function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

/**
 * Remove from the audit table what its retention no longer keeps: the client IP after its days, each event with days
 * of its own after them, every other event after the default days. A scheduled job of the project runs it daily and
 * records its result as an audit event
 *
 * @param {IAuditStore} store
 * @param {IAuditRetention} retention
 * @param {Date} now
 *
 * @returns {Promise<IAuditPurgeResult>}
 */
export async function purgeAudit(store: IAuditStore, retention: IAuditRetention, now: Date): Promise<IAuditPurgeResult> {
  const ownEvents = Object.keys(retention.eventDays);
  const clientIPCleared = await store.clearClientIPBefore(daysBefore(now, retention.clientIPDays));
  const ownDeleted = await Promise.all(
    Object.entries(retention.eventDays).map(async ([event, days]) => store.deleteBefore(daysBefore(now, days), [event], false))
  );
  const otherDeleted = await store.deleteBefore(daysBefore(now, retention.defaultDays), ownEvents, true);

  return { clientIPCleared, deleted: ownDeleted.reduce((sum, count) => sum + count, otherDeleted) };
}
