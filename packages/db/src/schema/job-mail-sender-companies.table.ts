import { integer, pgTable, text } from 'drizzle-orm/pg-core';

import { timestampColumns } from '../columns/timestamp.columns.js';

/**
 * The company a sender domain writes for, learned when the owner tied a reply from it to an application by hand: the
 * next reply from that domain finds the company by itself. `company_key` is the normalized name of the company, the
 * part of the dedup key of a vacancy before the separator. A shared domain — a job board, a tracking system, a mail
 * service — is never learned
 */
export const jobMailSenderCompanies = pgTable('job_mail_sender_companies', {
  job_mail_sender_company_id: integer('job_mail_sender_company_id').primaryKey().generatedAlwaysAsIdentity(),
  job_mail_sender_company_domain: text('job_mail_sender_company_domain').notNull().unique('job_mail_sender_companies_domain_uq'),
  job_mail_sender_company_key: text('job_mail_sender_company_key').notNull(),
  ...timestampColumns()
});
