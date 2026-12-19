import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { JobNameEnum } from '@job-agent/shared';

import { ApplicationService } from '../../applications/services/application.service.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { QueueAddLimitService } from '../../redis/services/queue-add-limit.service.js';
import type { IExtractVacancyJob } from '../interfaces/extract-vacancy-job.interface.js';
import type { IExtractionOrigin } from '../interfaces/extraction-origin.interface.js';
import type { IMailReplaySummaryJob } from '../interfaces/mail-replay-summary-job.interface.js';
import type { IMailReplyJob } from '../interfaces/mail-reply-job.interface.js';
import type { IOutOfFundsJob } from '../interfaces/out-of-funds-job.interface.js';
import type { ISourceBlockedJob } from '../interfaces/source-blocked-job.interface.js';
import type { ISourceCandidateJob } from '../interfaces/source-candidate-job.interface.js';
import type { IVacancyJob } from '../interfaces/vacancy-job.interface.js';
import type { IVacancyMatchJob } from '../interfaces/vacancy-match-job.interface.js';
import { VacancyRepository } from '../repositories/vacancy.repository.js';

/**
 * Puts the jobs one step hands to the next: extraction of vacancies and the events the owner is told about
 */
@Injectable()
export class PipelineEventsService {
  /**
   * @param {ApplicationService} applicationService
   * @param {VacancyRepository} vacancyRepository
   * @param {Queue} extractQueue
   * @param {Queue} notifyQueue
   * @param {RequestContextService} requestContext
   * @param {QueueAddLimitService} queueAddLimit
   */
  constructor(
    private readonly applicationService: ApplicationService,
    private readonly vacancyRepository: VacancyRepository,
    @InjectQueue('extract') private readonly extractQueue: Queue,
    @InjectQueue('notify') private readonly notifyQueue: Queue,
    private readonly requestContext: RequestContextService,
    private readonly queueAddLimit: QueueAddLimitService
  ) {}

  /**
   * Queue the extraction of the vacancies; one already waiting is not queued twice, a forced one is not lost to one
   * that is not
   *
   * @param {readonly number[]} vacancyIds
   * @param {IExtractionOrigin} [origin]
   *
   * @returns {Promise<void>}
   */
  async queueExtraction(vacancyIds: readonly number[], origin: IExtractionOrigin = {}): Promise<void> {
    const suffix = origin.force ? ':force' : '';

    await Promise.all(
      vacancyIds.map(async vacancyId =>
        this.extractQueue.add(
          JobNameEnum.EXTRACT_VACANCY,
          this.requestContext.jobData({
            vacancy_id: vacancyId,
            source_id: origin.sourceId,
            force: origin.force
          } satisfies IExtractVacancyJob),
          { deduplication: { id: `${JobNameEnum.EXTRACT_VACANCY}:${vacancyId}${suffix}` } }
        )
      )
    );
  }

  /**
   * Tell the owner about new `fit` and `almost` verdicts; a verdict already waiting is not queued twice
   *
   * @param {readonly number[]} vacancyMatchIds
   *
   * @returns {Promise<void>}
   */
  async vacanciesMatched(vacancyMatchIds: readonly number[]): Promise<void> {
    await Promise.all(
      vacancyMatchIds.map(async vacancyMatchId =>
        this.notifyQueue.add(
          JobNameEnum.VACANCY_MATCHED,
          this.requestContext.jobData({ vacancy_match_id: vacancyMatchId } satisfies IVacancyMatchJob),
          {
            deduplication: { id: `${JobNameEnum.VACANCY_MATCHED}:${vacancyMatchId}` }
          }
        )
      )
    );
  }

  /**
   * Mark the closed vacancies in the history of their applications, and tell the owner about the ones they got a card
   * for or pressed a button on
   *
   * @param {readonly number[]} vacancyIds
   *
   * @returns {Promise<void>}
   */
  async vacanciesClosed(vacancyIds: readonly number[]): Promise<void> {
    await this.applicationService.recordVacanciesClosed(vacancyIds);

    const notifiedIds = await this.vacancyRepository.findNotifiedIds(vacancyIds);

    await Promise.all(
      notifiedIds.map(async vacancyId =>
        this.notifyQueue.add(JobNameEnum.VACANCY_CLOSED, this.requestContext.jobData({ vacancy_id: vacancyId } satisfies IVacancyJob))
      )
    );
  }

  /**
   * Tell the owner a vacancy they heard of has changed
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<void>}
   */
  async vacancyChanged(vacancyId: number): Promise<void> {
    const [notifiedId] = await this.vacancyRepository.findNotifiedIds([vacancyId]);

    if (notifiedId !== undefined) {
      await this.notifyQueue.add(JobNameEnum.VACANCY_CHANGED, this.requestContext.jobData({ vacancy_id: vacancyId } satisfies IVacancyJob));
    }
  }

  /**
   * Hand the owner a vacancy whose page is never read, with what its listing said; one already waiting is not queued
   * twice
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<void>}
   */
  async vacancyUnread(vacancyId: number): Promise<void> {
    await this.notifyQueue.add(JobNameEnum.VACANCY_UNREAD, this.requestContext.jobData({ vacancy_id: vacancyId } satisfies IVacancyJob), {
      deduplication: { id: `${JobNameEnum.VACANCY_UNREAD}:${vacancyId}` }
    });
  }

  /**
   * Show the owner's latest choice about a vacancy under its Telegram messages; a sync already waiting is not queued
   * twice — it reads the latest choice when it runs. The owner waits for this one, so a Redis that is gone does not hold
   * it up; the sweep of `NOTIFY_PENDING` syncs a choice whose job was lost
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<void>}
   */
  async vacancyActionRecorded(vacancyId: number): Promise<void> {
    await this.queueAddLimit.run(
      async () => {
        await this.notifyQueue.add(
          JobNameEnum.VACANCY_ACTION_SYNC,
          this.requestContext.jobData({ vacancy_id: vacancyId } satisfies IVacancyJob),
          { deduplication: { id: `${JobNameEnum.VACANCY_ACTION_SYNC}:${vacancyId}` } }
        );
      },
      { vacancy_id: vacancyId }
    );
  }

  /**
   * Tell the owner the crawler stopped a source
   *
   * @param {number} sourceId
   *
   * @returns {Promise<void>}
   */
  async sourceBlocked(sourceId: number): Promise<void> {
    await this.notifyQueue.add(
      JobNameEnum.SOURCE_BLOCKED,
      this.requestContext.jobData({ source_id: sourceId } satisfies ISourceBlockedJob)
    );
  }

  /**
   * Tell the owner the mailbox refused the account — the job mail reading is off until the API starts again
   *
   * @returns {Promise<void>}
   */
  async jobMailDisabled(): Promise<void> {
    await this.notifyQueue.add(JobNameEnum.JOB_MAIL_DISABLED, this.requestContext.jobData({}));
  }

  /**
   * Tell the owner a paid API refused a request for money — once, by the caller that set its flag
   *
   * @param {IOutOfFundsJob} notice
   *
   * @returns {Promise<void>}
   */
  async outOfFunds(notice: IOutOfFundsJob): Promise<void> {
    await this.notifyQueue.add(JobNameEnum.OUT_OF_FUNDS, this.requestContext.jobData(notice));
  }

  /**
   * Offer the owner a company board the discovery found
   *
   * @param {number} sourceCandidateId
   *
   * @returns {Promise<void>}
   */
  async sourceCandidateProposed(sourceCandidateId: number): Promise<void> {
    await this.notifyQueue.add(
      JobNameEnum.SOURCE_CANDIDATE,
      this.requestContext.jobData({ source_candidate_id: sourceCandidateId } satisfies ISourceCandidateJob)
    );
  }

  /**
   * Tell the owner what a reply about an application said; one e-mail is told once
   *
   * @param {IMailReplyJob} reply
   *
   * @returns {Promise<void>}
   */
  async mailReplied(reply: IMailReplyJob): Promise<void> {
    await this.notifyQueue.add(JobNameEnum.MAIL_REPLY, this.requestContext.jobData(reply), {
      deduplication: { id: `${JobNameEnum.MAIL_REPLY}:${reply.job_mail_message_id}` }
    });
  }

  /**
   * Tell the owner what reading the mailbox again found, in one message
   *
   * @param {IMailReplaySummaryJob} summary
   *
   * @returns {Promise<void>}
   */
  async mailReplayed(summary: IMailReplaySummaryJob): Promise<void> {
    await this.notifyQueue.add(JobNameEnum.MAIL_REPLAY_SUMMARY, this.requestContext.jobData(summary));
  }
}
