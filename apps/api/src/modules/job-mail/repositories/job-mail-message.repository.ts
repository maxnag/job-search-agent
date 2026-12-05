import { Injectable } from '@nestjs/common';
import { eq, inArray, lte } from 'drizzle-orm';

import { applications, jobMailMessages, sources, vacancies } from '@job-agent/db';

import { DatabaseService } from '../../database/services/database.service.js';
import type { IJobMailKnown } from '../interfaces/job-mail-known.interface.js';
import type { JobMailMessageInsertType } from '../interfaces/job-mail-message-row.interface.js';
import type { IMailReplyCandidate } from '../interfaces/mail-reply-match.interface.js';

/**
 * Data access of the e-mails already read
 */
@Injectable()
export class JobMailMessageRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The e-mails among the given keys already read, with their kind and status
   *
   * @param {readonly string[]} keys
   *
   * @returns {Promise<Map<string, IJobMailKnown>>}
   */
  async findKnown(keys: readonly string[]): Promise<Map<string, IJobMailKnown>> {
    if (keys.length === 0) {
      return new Map();
    }

    const rows = await this.databaseService.db
      .select({
        key: jobMailMessages.job_mail_message_key,
        kind: jobMailMessages.job_mail_message_kind,
        status: jobMailMessages.job_mail_message_status
      })
      .from(jobMailMessages)
      .where(inArray(jobMailMessages.job_mail_message_key, [...keys]));

    return new Map(rows.map(row => [row.key, { kind: row.kind, status: row.status }]));
  }

  /**
   * The applications opened by the given moment, with their vacancy and its source — those a reply may be about
   *
   * @param {Date} openedBy
   *
   * @returns {Promise<IMailReplyCandidate[]>}
   */
  async findReplyCandidates(openedBy: Date): Promise<IMailReplyCandidate[]> {
    return this.databaseService.db
      .select({
        applicationId: applications.application_id,
        vacancyId: vacancies.vacancy_id,
        company: vacancies.vacancy_company,
        title: vacancies.vacancy_title,
        vacancyURL: vacancies.vacancy_url,
        sourceURL: sources.source_url,
        sourceFetchMode: sources.source_fetch_mode
      })
      .from(applications)
      .innerJoin(vacancies, eq(vacancies.vacancy_id, applications.vacancy_id))
      .innerJoin(sources, eq(sources.source_id, vacancies.source_id))
      .where(lte(applications.application_applied_at, openedBy));
  }

  /**
   * Record an e-mail read, or overwrite the row of one read again; the id of the row
   *
   * @param {JobMailMessageInsertType} row
   *
   * @throws {Error} `JOB_MAIL_MESSAGE_NOT_SAVED` if the database returned no row
   *
   * @returns {Promise<number>}
   */
  async save(row: JobMailMessageInsertType): Promise<number> {
    const { job_mail_message_key: _key, ...values } = row;
    const [saved] = await this.databaseService.db
      .insert(jobMailMessages)
      .values(row)
      .onConflictDoUpdate({
        target: jobMailMessages.job_mail_message_key,
        set: {
          source_id: null,
          application_id: null,
          job_mail_message_reply_kind: null,
          job_mail_message_links: 0,
          job_mail_message_positions: 0,
          job_mail_message_created: 0,
          job_mail_message_error: null,
          ...values
        }
      })
      .returning({ id: jobMailMessages.job_mail_message_id });

    if (!saved) {
      throw new Error(`JOB_MAIL_MESSAGE_NOT_SAVED: ${row.job_mail_message_provider_id}`);
    }

    return saved.id;
  }
}
