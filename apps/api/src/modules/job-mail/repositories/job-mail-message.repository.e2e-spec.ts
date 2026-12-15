import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applications, jobMailMessages, jobMailSenderCompanies, sources, truncateTables } from '@job-agent/db';
import {
  ApplicationStatusEnum,
  JobMailKindEnum,
  JobMailMessageStatusEnum,
  JobMailProviderEnum,
  MailReplyKindEnum
} from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { insertSource, insertVacancy } from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import type { JobMailMessageInsertType } from '../interfaces/job-mail-message-row.interface.js';
import { JobMailMessageRepository } from './job-mail-message.repository.js';

/**
 * Row of a fictional e-mail
 *
 * @param {string} key
 * @param {Partial<JobMailMessageInsertType>} changes
 *
 * @returns {JobMailMessageInsertType}
 */
function row(key: string, changes: Partial<JobMailMessageInsertType> = {}): JobMailMessageInsertType {
  return {
    job_mail_message_key: key,
    job_mail_message_provider: JobMailProviderEnum.IMAP,
    job_mail_message_provider_id: `7:${key.length}`,
    job_mail_message_sender_domain: 'jobs.example.com',
    job_mail_message_received_at: new Date('2026-11-24T08:00:00Z'),
    job_mail_message_kind: JobMailKindEnum.OTHER,
    job_mail_message_status: JobMailMessageStatusEnum.IGNORED,
    ...changes
  };
}

describe('JobMailMessageRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: JobMailMessageRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [JobMailMessageRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(JobMailMessageRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [jobMailMessages, jobMailSenderCompanies, sources]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('stores the e-mails read and tells the kind and status of the ones it knows', async () => {
    const source = await insertSource(database, { source_url: 'mailto:@jobs.example.com' });

    await repository.save(row('<a@example.com>'));
    await repository.save(
      row('<b@example.com>', {
        source_id: source.source_id,
        job_mail_message_kind: JobMailKindEnum.JOB_ALERT,
        job_mail_message_status: JobMailMessageStatusEnum.PROCESSED,
        job_mail_message_links: 4,
        job_mail_message_positions: 4,
        job_mail_message_created: 2
      })
    );

    await expect(repository.findKnown(['<a@example.com>', '<b@example.com>', '<c@example.com>'])).resolves.toEqual(
      new Map([
        ['<a@example.com>', { kind: 'other', status: 'ignored' }],
        ['<b@example.com>', { kind: 'job_alert', status: 'processed' }]
      ])
    );

    const [alert] = await database.db.select().from(jobMailMessages).where(eq(jobMailMessages.job_mail_message_key, '<b@example.com>'));

    expect(alert).toMatchObject({
      source_id: source.source_id,
      job_mail_message_status: 'processed',
      job_mail_message_created: 2,
      job_mail_message_error: null,
      dt_update: null
    });
  });

  it('answers the id of the row, and overwrites the row of an e-mail read again — what it no longer says is cleared', async () => {
    const source = await insertSource(database, { source_url: 'mailto:@jobs.example.com' });
    const first = await repository.save(
      row('<a@example.com>', {
        source_id: source.source_id,
        job_mail_message_kind: JobMailKindEnum.JOB_ALERT,
        job_mail_message_status: JobMailMessageStatusEnum.FAILED,
        job_mail_message_links: 3,
        job_mail_message_error: 'JOB_MAIL_MESSAGE_GONE'
      })
    );
    const second = await repository.save(
      row('<a@example.com>', {
        job_mail_message_kind: JobMailKindEnum.RECRUITER,
        job_mail_message_status: JobMailMessageStatusEnum.PROCESSED,
        job_mail_message_reply_kind: MailReplyKindEnum.RECEIVED
      })
    );

    expect(second).toBe(first);

    await repository.save(row('<b@example.com>', { job_mail_message_reply_company: 'Northwind', job_mail_message_reply_summary: 'Hi' }));
    await repository.save(row('<b@example.com>'));

    await expect(
      database.db
        .select({ company: jobMailMessages.job_mail_message_reply_company, summary: jobMailMessages.job_mail_message_reply_summary })
        .from(jobMailMessages)
        .where(eq(jobMailMessages.job_mail_message_key, '<b@example.com>'))
    ).resolves.toEqual([{ company: null, summary: null }]);
    await database.db.delete(jobMailMessages).where(eq(jobMailMessages.job_mail_message_key, '<b@example.com>'));

    const rows = await database.db.select().from(jobMailMessages);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      job_mail_message_id: first,
      source_id: null,
      application_id: null,
      job_mail_message_kind: 'recruiter',
      job_mail_message_status: 'processed',
      job_mail_message_reply_kind: 'received',
      job_mail_message_links: 0,
      job_mail_message_error: null
    });
    expect(rows[0]?.dt_update).not.toBeNull();
  });

  it('keeps the row of an e-mail when its source is deleted', async () => {
    const source = await insertSource(database, { source_url: 'mailto:@jobs.example.com' });

    await repository.save(row('<a@example.com>', { source_id: source.source_id }));
    await database.db.delete(sources).where(eq(sources.source_id, source.source_id));

    await expect(repository.findKnown(['<a@example.com>'])).resolves.toHaveProperty('size', 1);
    await expect(database.db.select({ sourceId: jobMailMessages.source_id }).from(jobMailMessages)).resolves.toEqual([{ sourceId: null }]);
  });

  it('asks the database nothing for no keys', async () => {
    await expect(repository.findKnown([])).resolves.toEqual(new Map());
  });

  describe('findReplyCandidates', () => {
    it('lists the applications opened by the moment, with their vacancy and its source', async () => {
      const source = await insertSource(database, { source_url: 'https://www.comeet.com/jobs/northwind/7A.00A' });
      const early = (await insertVacancy(database, source.source_id, { vacancy_title: 'Backend Developer', vacancy_company: 'Northwind' }))
        .vacancy_id;
      const late = (await insertVacancy(database, source.source_id, { vacancy_title: 'Data Engineer' })).vacancy_id;
      const [opened] = await database.db
        .insert(applications)
        .values([
          {
            vacancy_id: early,
            application_status: ApplicationStatusEnum.APPLIED,
            application_applied_at: new Date('2026-12-03T09:00:00Z'),
            application_status_at: '2026-12-03'
          },
          {
            vacancy_id: late,
            application_status: ApplicationStatusEnum.APPLIED,
            application_applied_at: new Date('2026-12-04T09:00:01Z'),
            application_status_at: '2026-12-04'
          }
        ])
        .returning();

      await expect(repository.findReplyCandidates(new Date('2026-12-04T09:00:00Z'))).resolves.toEqual([
        {
          applicationId: opened?.application_id,
          vacancyId: early,
          company: 'Northwind',
          title: 'Backend Developer',
          vacancyURL: expect.any(String) as unknown,
          sourceURL: 'https://www.comeet.com/jobs/northwind/7A.00A',
          sourceFetchMode: source.source_fetch_mode,
          companyKey: 'northwind',
          appliedAt: new Date('2026-12-03T09:00:00Z')
        }
      ]);
      await expect(repository.findReplyCandidates(new Date('2026-12-04T09:00:01Z'))).resolves.toHaveLength(2);
    });
  });

  describe('replies waiting for the owner', () => {
    /**
     * Store a reply as the reading does
     *
     * @param {string} key
     * @param {Partial<JobMailMessageInsertType>} [changes]
     *
     * @returns {Promise<number>}
     */
    async function reply(key: string, changes: Partial<JobMailMessageInsertType> = {}): Promise<number> {
      return repository.save(
        row(key, {
          job_mail_message_kind: JobMailKindEnum.RECRUITER,
          job_mail_message_status: JobMailMessageStatusEnum.UNMATCHED,
          job_mail_message_reply_kind: MailReplyKindEnum.REJECTED,
          job_mail_message_reply_company: 'Northwind',
          job_mail_message_reply_position: 'Data Engineer',
          job_mail_message_reply_summary: 'They went on with others',
          job_mail_message_reply_event_date: '2026-12-01',
          ...changes
        })
      );
    }

    it('lists and counts the replies tied to no application, the latest first, never another e-mail', async () => {
      const older = await reply('<r1@example.com>', { job_mail_message_received_at: new Date('2026-11-20T08:00:00Z') });
      const newer = await reply('<r2@example.com>', { job_mail_message_received_at: new Date('2026-11-24T08:00:00Z') });

      await reply('<r3@example.com>', { job_mail_message_status: JobMailMessageStatusEnum.DISMISSED });
      await repository.save(row('<other@example.com>', { job_mail_message_status: JobMailMessageStatusEnum.UNMATCHED }));

      const unmatched = await repository.findUnmatched();

      expect(unmatched.total).toBe(2);
      expect(unmatched.replies.map(found => found.jobMailMessageId)).toEqual([newer, older]);
      expect(unmatched.replies[0]).toEqual({
        jobMailMessageId: newer,
        messageKey: '<r2@example.com>',
        status: 'unmatched',
        kind: 'rejected',
        company: 'Northwind',
        position: 'Data Engineer',
        summary: 'They went on with others',
        eventDate: '2026-12-01',
        senderDomain: 'jobs.example.com',
        receivedAt: new Date('2026-11-24T08:00:00Z'),
        applicationId: null,
        byOwner: false
      });
      await expect(repository.countUnmatched()).resolves.toBe(2);
    });

    it('finds a reply by its id, never another e-mail', async () => {
      const id = await reply('<r1@example.com>');
      const other = await repository.save(row('<other@example.com>'));

      await expect(repository.findReply(id)).resolves.toMatchObject({ jobMailMessageId: id, kind: 'rejected' });
      await expect(repository.findReply(other)).resolves.toBeUndefined();
      await expect(repository.findReply(999_999)).resolves.toBeUndefined();
    });

    it('writes a decision and lists the decided replies due to be archived until the mark is cleared', async () => {
      const id = await reply('<r1@example.com>');

      await repository.decide(id, { status: JobMailMessageStatusEnum.DISMISSED, applicationId: null, byOwner: true, archiveDue: true });

      await expect(repository.findReply(id)).resolves.toMatchObject({ status: 'dismissed', byOwner: true });
      await expect(repository.findArchiveDue()).resolves.toEqual([
        { jobMailMessageId: id, messageKey: '<r1@example.com>', providerId: '7:16' }
      ]);
      await expect(repository.countUnmatched()).resolves.toBe(0);

      await repository.clearArchiveDue(id);

      await expect(repository.findArchiveDue()).resolves.toEqual([]);
    });

    it('learns the company of a sender domain, takes a new one for it, and forgets it only for that company', async () => {
      await expect(repository.findLearnedCompany('northwind.example')).resolves.toBeNull();

      await repository.learnCompany('northwind.example', 'northwind');
      await repository.learnCompany('northwind.example', 'northwind labs');

      await expect(repository.findLearnedCompany('northwind.example')).resolves.toBe('northwind labs');

      await repository.forgetCompany('northwind.example', 'northwind');

      await expect(repository.findLearnedCompany('northwind.example')).resolves.toBe('northwind labs');

      await repository.forgetCompany('northwind.example', 'northwind labs');

      await expect(repository.findLearnedCompany('northwind.example')).resolves.toBeNull();
    });

    it('gives the companies learned for the domains asked, asking nothing for none', async () => {
      await repository.learnCompany('northwind.example', 'northwind');
      await repository.learnCompany('contoso.example', 'contoso');

      await expect(repository.findLearnedCompanies(['northwind.example', 'northwind.example', 'fabrikam.example'])).resolves.toEqual(
        new Map([['northwind.example', 'northwind']])
      );
      await expect(repository.findLearnedCompanies([])).resolves.toEqual(new Map());
    });

    it('gives each sender domain of the replies tied to the applications asked, once, asking nothing for none', async () => {
      const source = await insertSource(database);
      const [first, second, other] = await database.db
        .insert(applications)
        .values(
          await Promise.all(
            [1, 2, 3].map(async () => ({
              vacancy_id: (await insertVacancy(database, source.source_id)).vacancy_id,
              application_status: ApplicationStatusEnum.APPLIED,
              application_applied_at: new Date('2026-12-03T09:00:00Z'),
              application_status_at: '2026-12-03'
            }))
          )
        )
        .returning();

      await reply('<a@northwind.example>', {
        application_id: first?.application_id,
        job_mail_message_sender_domain: 'talent.northwind.example'
      });
      await reply('<b@northwind.example>', {
        application_id: first?.application_id,
        job_mail_message_sender_domain: 'talent.northwind.example'
      });
      await reply('<c@contoso.example>', { application_id: other?.application_id, job_mail_message_sender_domain: 'contoso.example' });
      await reply('<d@fabrikam.example>', { job_mail_message_sender_domain: 'fabrikam.example' });

      await expect(repository.findRepliedDomains([first?.application_id ?? 0, second?.application_id ?? 0])).resolves.toEqual([
        { applicationId: first?.application_id, senderDomain: 'talent.northwind.example' }
      ]);
      await expect(repository.findRepliedDomains([])).resolves.toEqual([]);
    });
  });
});
