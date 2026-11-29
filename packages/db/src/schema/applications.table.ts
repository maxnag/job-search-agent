import { date, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import type { ApplicationChannelEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { timestampColumns } from '../columns/timestamp.columns.js';
import { resumes } from './resumes.table.js';
import { vacancies } from './vacancies.table.js';

/**
 * Applications the owner sent, one per vacancy, opened by the choice `applied` from any channel. `resume_id` is the
 * current resume of the best fitting profile when it was opened — null when none fitted; `application_channel` is null
 * until the owner tells it. `application_status` and `application_status_at` copy the latest row of
 * `application_events` — by its day, then the order of writing —, so the list filters and sorts without a subquery
 */
export const applications = pgTable('applications', {
  application_id: integer('application_id').primaryKey().generatedAlwaysAsIdentity(),
  vacancy_id: integer('vacancy_id')
    .notNull()
    .unique('applications_vacancy_id_uq')
    .references(() => vacancies.vacancy_id, { onDelete: 'cascade' }),
  resume_id: integer('resume_id').references(() => resumes.resume_id, { onDelete: 'set null' }),
  application_channel: text('application_channel').$type<ApplicationChannelEnum>(),
  application_status: text('application_status').$type<ApplicationStatusEnum>().notNull(),
  application_applied_at: timestamp('application_applied_at', { withTimezone: true }).notNull(),
  application_status_at: date('application_status_at', { mode: 'string' }).notNull(),
  ...timestampColumns()
});
