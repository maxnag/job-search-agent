import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, lte, sql } from 'drizzle-orm';

import { applications, jobMailMessages, jobMailSenderCompanies, sources, vacancies } from '@job-agent/db';
import { JobMailMessageStatusEnum, type MailReplyKindEnum } from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import { companyKey } from '../../report/helpers/company-key.helper.js';
import type { IJobMailKnown } from '../interfaces/job-mail-known.interface.js';
import type { JobMailMessageInsertType } from '../interfaces/job-mail-message-row.interface.js';
import type { IMailReplyCandidate, IRepliedDomain } from '../interfaces/mail-reply-match.interface.js';
import type { IMailArchiveDue, IMailReplyDecision, IMailReplyRow, IMailReplyRows } from '../interfaces/mail-reply-row.interface.js';

/**
 * Most replies tied to no application one list shows
 *
 * @type {number}
 */
const UNMATCHED_MAX_ROWS = 200;

/**
 * Columns of a stored reply
 *
 * @type {object}
 */
const REPLY_COLUMNS = {
  jobMailMessageId: jobMailMessages.job_mail_message_id,
  messageKey: jobMailMessages.job_mail_message_key,
  status: jobMailMessages.job_mail_message_status,
  kind: sql<MailReplyKindEnum>`${jobMailMessages.job_mail_message_reply_kind}`,
  company: jobMailMessages.job_mail_message_reply_company,
  position: jobMailMessages.job_mail_message_reply_position,
  summary: jobMailMessages.job_mail_message_reply_summary,
  eventDate: jobMailMessages.job_mail_message_reply_event_date,
  senderDomain: jobMailMessages.job_mail_message_sender_domain,
  receivedAt: jobMailMessages.job_mail_message_received_at,
  applicationId: jobMailMessages.application_id,
  byOwner: jobMailMessages.job_mail_message_by_owner
};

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
        companyKey: companyKey(),
        title: vacancies.vacancy_title,
        vacancyURL: vacancies.vacancy_url,
        sourceURL: sources.source_url,
        sourceFetchMode: sources.source_fetch_mode,
        appliedAt: applications.application_applied_at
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
          job_mail_message_reply_company: null,
          job_mail_message_reply_position: null,
          job_mail_message_reply_summary: null,
          job_mail_message_reply_event_date: null,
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

  /**
   * A stored reply about an application
   *
   * @param {number} jobMailMessageId
   *
   * @returns {Promise<IMailReplyRow | undefined>}
   */
  async findReply(jobMailMessageId: number): Promise<IMailReplyRow | undefined> {
    const [row] = await this.databaseService.db
      .select(REPLY_COLUMNS)
      .from(jobMailMessages)
      .where(and(eq(jobMailMessages.job_mail_message_id, jobMailMessageId), isNotNull(jobMailMessages.job_mail_message_reply_kind)))
      .limit(1);

    return row;
  }

  /**
   * The replies tied to no single application, the latest first, with the number of all of them
   *
   * @returns {Promise<IMailReplyRows>}
   */
  async findUnmatched(): Promise<IMailReplyRows> {
    const rows = await this.databaseService.db
      .select({ ...REPLY_COLUMNS, total: sql<number>`count(*) over ()`.mapWith(Number) })
      .from(jobMailMessages)
      .where(
        and(
          eq(jobMailMessages.job_mail_message_status, JobMailMessageStatusEnum.UNMATCHED),
          isNotNull(jobMailMessages.job_mail_message_reply_kind)
        )
      )
      .orderBy(desc(jobMailMessages.job_mail_message_received_at), desc(jobMailMessages.job_mail_message_id))
      .limit(UNMATCHED_MAX_ROWS);

    return { total: rows[0]?.total ?? 0, replies: rows.map(({ total: _total, ...row }) => row) };
  }

  /**
   * Number of the replies tied to no single application
   *
   * @returns {Promise<number>}
   */
  async countUnmatched(): Promise<number> {
    return this.databaseService.db.$count(
      jobMailMessages,
      and(
        eq(jobMailMessages.job_mail_message_status, JobMailMessageStatusEnum.UNMATCHED),
        isNotNull(jobMailMessages.job_mail_message_reply_kind)
      )
    );
  }

  /**
   * Write how a reply was decided
   *
   * @param {number} jobMailMessageId
   * @param {IMailReplyDecision} decision
   *
   * @returns {Promise<void>}
   */
  async decide(jobMailMessageId: number, decision: IMailReplyDecision): Promise<void> {
    await this.databaseService.db
      .update(jobMailMessages)
      .set({
        job_mail_message_status: decision.status,
        application_id: decision.applicationId,
        job_mail_message_by_owner: decision.byOwner,
        job_mail_message_archive_due: decision.archiveDue
      })
      .where(eq(jobMailMessages.job_mail_message_id, jobMailMessageId));
  }

  /**
   * The decided replies the next reading of the mailbox archives
   *
   * @returns {Promise<IMailArchiveDue[]>}
   */
  async findArchiveDue(): Promise<IMailArchiveDue[]> {
    return this.databaseService.db
      .select({
        jobMailMessageId: jobMailMessages.job_mail_message_id,
        messageKey: jobMailMessages.job_mail_message_key,
        providerId: jobMailMessages.job_mail_message_provider_id
      })
      .from(jobMailMessages)
      .where(eq(jobMailMessages.job_mail_message_archive_due, true));
  }

  /**
   * A decided reply is archived, or is no longer in the inbox
   *
   * @param {number} jobMailMessageId
   *
   * @returns {Promise<void>}
   */
  async clearArchiveDue(jobMailMessageId: number): Promise<void> {
    await this.databaseService.db
      .update(jobMailMessages)
      .set({ job_mail_message_archive_due: false })
      .where(eq(jobMailMessages.job_mail_message_id, jobMailMessageId));
  }

  /**
   * The company the owner tied a reply from this sender domain to, null when none
   *
   * @param {string} domain
   *
   * @returns {Promise<string | null>}
   */
  async findLearnedCompany(domain: string): Promise<string | null> {
    const [row] = await this.databaseService.db
      .select({ companyKey: jobMailSenderCompanies.job_mail_sender_company_key })
      .from(jobMailSenderCompanies)
      .where(eq(jobMailSenderCompanies.job_mail_sender_company_domain, domain))
      .limit(1);

    return row?.companyKey ?? null;
  }

  /**
   * The sender domains of the replies tied to these applications, by code or by the owner
   *
   * @param {readonly number[]} applicationIds
   *
   * @returns {Promise<IRepliedDomain[]>}
   */
  async findRepliedDomains(applicationIds: readonly number[]): Promise<IRepliedDomain[]> {
    if (applicationIds.length === 0) {
      return [];
    }

    const rows = await this.databaseService.db
      .selectDistinct({ applicationId: jobMailMessages.application_id, senderDomain: jobMailMessages.job_mail_message_sender_domain })
      .from(jobMailMessages)
      .where(inArray(jobMailMessages.application_id, [...new Set(applicationIds)]));

    return rows.flatMap(row => (row.applicationId === null ? [] : [{ applicationId: row.applicationId, senderDomain: row.senderDomain }]));
  }

  /**
   * The companies learned for these sender domains, by domain
   *
   * @param {readonly string[]} domains Registered domains
   *
   * @returns {Promise<Map<string, string>>} Company key by domain
   */
  async findLearnedCompanies(domains: readonly string[]): Promise<Map<string, string>> {
    if (domains.length === 0) {
      return new Map();
    }

    const rows = await this.databaseService.db
      .select({
        domain: jobMailSenderCompanies.job_mail_sender_company_domain,
        companyKey: jobMailSenderCompanies.job_mail_sender_company_key
      })
      .from(jobMailSenderCompanies)
      .where(inArray(jobMailSenderCompanies.job_mail_sender_company_domain, [...new Set(domains)]));

    return new Map(rows.map(row => [row.domain, row.companyKey]));
  }

  /**
   * Remember the company a sender domain writes for; a domain learned before takes the new company
   *
   * @param {string} domain
   * @param {string} key
   *
   * @returns {Promise<void>}
   */
  async learnCompany(domain: string, key: string): Promise<void> {
    await this.databaseService.db
      .insert(jobMailSenderCompanies)
      .values({ job_mail_sender_company_domain: domain, job_mail_sender_company_key: key })
      .onConflictDoUpdate({
        target: jobMailSenderCompanies.job_mail_sender_company_domain,
        set: { job_mail_sender_company_key: key }
      });
  }

  /**
   * Forget that a sender domain writes for a company
   *
   * @param {string} domain
   * @param {string} key
   *
   * @returns {Promise<void>}
   */
  async forgetCompany(domain: string, key: string): Promise<void> {
    await this.databaseService.db
      .delete(jobMailSenderCompanies)
      .where(
        and(eq(jobMailSenderCompanies.job_mail_sender_company_domain, domain), eq(jobMailSenderCompanies.job_mail_sender_company_key, key))
      );
  }
}
