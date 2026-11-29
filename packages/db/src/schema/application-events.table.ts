import { date, index, integer, pgTable, text } from 'drizzle-orm/pg-core';

import type { ApplicationStatusEnum } from '@job-agent/shared';

import { timestampColumns } from '../columns/timestamp.columns.js';
import { applications } from './applications.table.js';

/**
 * History of an application: each status the owner set, with the day of the event they gave (`YYYY-MM-DD`, local to
 * the owner's machine) and a note. The first row is `applied`, written when the application is opened. Rows of one day
 * follow each other in the order they were written
 */
export const applicationEvents = pgTable(
  'application_events',
  {
    application_event_id: integer('application_event_id').primaryKey().generatedAlwaysAsIdentity(),
    application_id: integer('application_id')
      .notNull()
      .references(() => applications.application_id, { onDelete: 'cascade' }),
    application_event_status: text('application_event_status').$type<ApplicationStatusEnum>().notNull(),
    application_event_at: date('application_event_at', { mode: 'string' }).notNull(),
    application_event_note: text('application_event_note'),
    ...timestampColumns()
  },
  table => [index('application_events_application_id_idx').on(table.application_id)]
);
