import { integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import type { ViewedKindEnum } from '@job-agent/shared';

import { timestampColumns } from '../columns/timestamp.columns.js';

/**
 * Records the owner opened in the web UI, one row per record, so every device shows them as opened.
 * `viewed_record_key` is the id of the record as text — a company has no id, its key is the normalized name
 */
export const viewedRecords = pgTable(
  'viewed_records',
  {
    viewed_record_id: integer('viewed_record_id').primaryKey().generatedAlwaysAsIdentity(),
    viewed_record_kind: text('viewed_record_kind').$type<ViewedKindEnum>().notNull(),
    viewed_record_key: text('viewed_record_key').notNull(),
    viewed_record_viewed_at: timestamp('viewed_record_viewed_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestampColumns()
  },
  table => [unique('viewed_records_kind_key_uq').on(table.viewed_record_kind, table.viewed_record_key)]
);
