import { type AnyColumn, type SQL, and, eq, sql } from 'drizzle-orm';

import { viewedRecords } from '@job-agent/db';
import type { ViewedKindEnum } from '@job-agent/shared';

/**
 * The condition that joins a row of a list to its mark *opened*
 *
 * @param {ViewedKindEnum} kind
 * @param {AnyColumn | SQL} key Id of the row, or the key of a company
 *
 * @returns {SQL | undefined}
 */
export function viewedJoin(kind: ViewedKindEnum, key: AnyColumn | SQL): SQL | undefined {
  return and(eq(viewedRecords.viewed_record_kind, kind), sql`${viewedRecords.viewed_record_key} = (${key})::text`);
}

/**
 * Whether the joined row is marked as opened
 *
 * @returns {SQL<boolean>}
 */
export function isViewed(): SQL<boolean> {
  return sql<boolean>`(${viewedRecords.viewed_record_id} is not null)`;
}

/**
 * Whether the group of joined rows is marked as opened, for a query that groups
 *
 * @returns {SQL<boolean>}
 */
export function isGroupViewed(): SQL<boolean> {
  return sql<boolean>`bool_or(${viewedRecords.viewed_record_id} is not null)`;
}
