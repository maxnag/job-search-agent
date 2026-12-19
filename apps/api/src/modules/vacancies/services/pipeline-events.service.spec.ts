import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApplicationStatusEnum, JobMailMessageStatusEnum, JobNameEnum, MailReplyKindEnum, QueueNameEnum } from '@job-agent/shared';

import { createQueueAddLimitMock, passQueueAddLimit } from '../../../../test/queue-add-limit.mock.js';
import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { QueueAddLimitService } from '../../redis/services/queue-add-limit.service.js';
import { VacancyRepository } from '../repositories/vacancy.repository.js';
import { PipelineEventsService } from './pipeline-events.service.js';

describe('PipelineEventsService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: PipelineEventsService;
  let applications: DeepMocked<ApplicationService>;
  let vacancies: DeepMocked<VacancyRepository>;
  let extractQueue: DeepMocked<Queue>;
  let notifyQueue: DeepMocked<Queue>;
  let queueAddLimit: DeepMocked<QueueAddLimitService>;

  beforeEach(async () => {
    applications = createMock<ApplicationService>();
    vacancies = createMock<VacancyRepository>();
    extractQueue = createMock<Queue>();
    notifyQueue = createMock<Queue>();
    queueAddLimit = createQueueAddLimitMock();
    moduleFixture = await Test.createTestingModule({
      providers: [
        { provide: RequestContextService, useValue: createRequestContextMock() },
        PipelineEventsService,
        { provide: ApplicationService, useValue: applications },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: getQueueToken(QueueNameEnum.EXTRACT), useValue: extractQueue },
        { provide: getQueueToken(QueueNameEnum.NOTIFY), useValue: notifyQueue },
        { provide: QueueAddLimitService, useValue: queueAddLimit }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(PipelineEventsService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('queues one deduplicated extraction per vacancy', async () => {
    await subjectUnderTest.queueExtraction([7, 8]);

    expect(extractQueue.add.mock.calls).toEqual([
      [JobNameEnum.EXTRACT_VACANCY, { vacancy_id: 7 }, { deduplication: { id: `${JobNameEnum.EXTRACT_VACANCY}:7` } }],
      [JobNameEnum.EXTRACT_VACANCY, { vacancy_id: 8 }, { deduplication: { id: `${JobNameEnum.EXTRACT_VACANCY}:8` } }]
    ]);
  });

  it('carries the request id of the chain on to every job it queues', async () => {
    const requestContext = moduleFixture.get<DeepMocked<RequestContextService>>(RequestContextService);

    requestContext.jobData.mockImplementation(data => ({ ...data, request_id: 'chain-of-the-owner' }));

    await subjectUnderTest.queueExtraction([7]);
    await subjectUnderTest.sourceBlocked(3);

    expect(extractQueue.add.mock.calls[0]?.[1]).toEqual({ vacancy_id: 7, request_id: 'chain-of-the-owner' });
    expect(notifyQueue.add.mock.calls[0]?.[1]).toEqual({ source_id: 3, request_id: 'chain-of-the-owner' });
  });

  it('names the source that asked, a forced extraction apart from one that is not', async () => {
    await subjectUnderTest.queueExtraction([7], { sourceId: 3, force: true });

    expect(extractQueue.add).toHaveBeenCalledWith(
      JobNameEnum.EXTRACT_VACANCY,
      { vacancy_id: 7, source_id: 3, force: true },
      { deduplication: { id: `${JobNameEnum.EXTRACT_VACANCY}:7:force` } }
    );
  });

  it('queues nothing for no vacancy', async () => {
    await subjectUnderTest.queueExtraction([]);
    await subjectUnderTest.vacanciesMatched([]);

    expect(extractQueue.add).not.toHaveBeenCalled();
    expect(notifyQueue.add).not.toHaveBeenCalled();
  });

  it('queues one deduplicated card per new match', async () => {
    await subjectUnderTest.vacanciesMatched([31]);

    expect(notifyQueue.add).toHaveBeenCalledWith(
      JobNameEnum.VACANCY_MATCHED,
      { vacancy_match_id: 31 },
      {
        deduplication: { id: `${JobNameEnum.VACANCY_MATCHED}:31` }
      }
    );
  });

  it('queues one deduplicated sync of the choice per vacancy', async () => {
    await subjectUnderTest.vacancyActionRecorded(7);

    expect(notifyQueue.add).toHaveBeenCalledWith(
      JobNameEnum.VACANCY_ACTION_SYNC,
      { vacancy_id: 7 },
      {
        deduplication: { id: `${JobNameEnum.VACANCY_ACTION_SYNC}:7` }
      }
    );
  });

  it('does not hold up the choice of the owner while Redis is gone', async () => {
    passQueueAddLimit(queueAddLimit);
    notifyQueue.add.mockImplementation(async () => new Promise<never>(() => undefined));

    await expect(subjectUnderTest.vacancyActionRecorded(7)).resolves.toBeUndefined();

    expect(notifyQueue.add).toHaveBeenCalledTimes(1);
    expect(queueAddLimit.run).toHaveBeenCalledWith(expect.any(Function), { vacancy_id: 7 });
  });

  it('queues the card of a vacancy with no description once while it waits', async () => {
    await subjectUnderTest.vacancyUnread(7);

    expect(notifyQueue.add).toHaveBeenCalledWith('vacancy-unread', { vacancy_id: 7 }, { deduplication: { id: 'vacancy-unread:7' } });
  });

  it('tells about closed vacancies only the ones the owner got a card for', async () => {
    vacancies.findNotifiedIds.mockResolvedValue([8]);

    await subjectUnderTest.vacanciesClosed([7, 8]);

    expect(vacancies.findNotifiedIds).toHaveBeenCalledWith([7, 8]);
    expect(notifyQueue.add.mock.calls).toEqual([[JobNameEnum.VACANCY_CLOSED, { vacancy_id: 8 }]]);
  });

  it('marks every closed vacancy in the history of its application, told about or not', async () => {
    vacancies.findNotifiedIds.mockResolvedValue([]);

    await subjectUnderTest.vacanciesClosed([7, 8]);

    expect(applications.recordVacanciesClosed).toHaveBeenCalledWith([7, 8]);
    expect(notifyQueue.add).not.toHaveBeenCalled();
  });

  it('tells about a changed vacancy the owner got a card for', async () => {
    vacancies.findNotifiedIds.mockResolvedValue([7]);

    await subjectUnderTest.vacancyChanged(7);

    expect(notifyQueue.add).toHaveBeenCalledWith(JobNameEnum.VACANCY_CHANGED, { vacancy_id: 7 });
  });

  it('keeps quiet about a changed vacancy the owner never saw', async () => {
    vacancies.findNotifiedIds.mockResolvedValue([]);

    await subjectUnderTest.vacancyChanged(7);

    expect(notifyQueue.add).not.toHaveBeenCalled();
  });

  it('tells about a stopped source', async () => {
    await subjectUnderTest.sourceBlocked(1);

    expect(notifyQueue.add).toHaveBeenCalledWith(JobNameEnum.SOURCE_BLOCKED, { source_id: 1 });
  });

  it('tells that the mailbox refused the password', async () => {
    await subjectUnderTest.jobMailDisabled();

    expect(notifyQueue.add).toHaveBeenCalledWith(JobNameEnum.JOB_MAIL_DISABLED, {});
  });

  it('tells what a reply said, once per e-mail', async () => {
    const reply = {
      job_mail_message_id: 90,
      mail_status: JobMailMessageStatusEnum.PROCESSED,
      kind: MailReplyKindEnum.RECEIVED,
      status: ApplicationStatusEnum.RESPONDED,
      company: 'Northwind',
      summary: 'Application received',
      event_date: null,
      vacancy_id: 7,
      fitting_vacancy_ids: []
    };

    await subjectUnderTest.mailReplied(reply);

    expect(notifyQueue.add).toHaveBeenCalledWith('mail-reply', reply, { deduplication: { id: 'mail-reply:90' } });
  });

  it('tells in one message what reading the mailbox again found', async () => {
    await subjectUnderTest.mailReplayed({ replies: 16, events: 15, unmatched: 1 });

    expect(notifyQueue.add).toHaveBeenCalledWith('mail-replay-summary', { replies: 16, events: 15, unmatched: 1 });
  });

  it('offers a company board the discovery found', async () => {
    await subjectUnderTest.sourceCandidateProposed(5);

    expect(notifyQueue.add).toHaveBeenCalledWith(JobNameEnum.SOURCE_CANDIDATE, { source_candidate_id: 5 });
  });
});
