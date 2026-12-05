import { date, index, integer, pgTable, text } from 'drizzle-orm/pg-core';

import { ApplicationEventSourceEnum, type ApplicationStatusEnum } from '@job-agent/shared';

import { timestampColumns } from '../columns/timestamp.columns.js';
import { applications } from './applications.table.js';
import { jobMailMessages } from './job-mail-messages.table.js';

/**
 * History of an application: each status with the day of the event (`YYYY-MM-DD`, local to the owner's machine) and a
 * note. The first row is `applied`, written when the application is opened. `application_event_source` is `web` for a
 * status the owner set, `mail` for one the code read from a reply; `job_mail_message_id` is that e-mail — one event at
 * most per e-mail. Rows of one day follow each other in the order they were written
 */
export const applicationEvents = pgTable(
  'application_events',
  {
    application_event_id: integer('application_event_id').primaryKey().generatedAlwaysAsIdentity(),
    application_id: integer('application_id')
      .notNull()
      .references(() => applications.application_id, { onDelete: 'cascade' }),
    job_mail_message_id: integer('job_mail_message_id')
      .unique('application_events_job_mail_message_id_uq')
      .references(() => jobMailMessages.job_mail_message_id, { onDelete: 'set null' }),
    application_event_status: text('application_event_status').$type<ApplicationStatusEnum>().notNull(),
    application_event_at: date('application_event_at', { mode: 'string' }).notNull(),
    application_event_note: text('application_event_note'),
    application_event_source: text('application_event_source')
      .$type<ApplicationEventSourceEnum>()
      .notNull()
      .default(ApplicationEventSourceEnum.WEB),
    ...timestampColumns()
  },
  table => [index('application_events_application_id_idx').on(table.application_id)]
);
