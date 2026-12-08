import { OnWorkerEvent, Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import { GrammyError } from 'grammy';

import { JobNameEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { QueueWorkerHost } from '../../queues/consumers/queue-worker.host.js';
import { jobErrorOptions, toJobError } from '../../queues/helpers/job-error.helper.js';
import { logJobFailure } from '../../queues/helpers/job-failure.helper.js';
import { RedisService } from '../../redis/services/redis.service.js';
import type { IMailReplaySummaryJob } from '../../vacancies/interfaces/mail-replay-summary-job.interface.js';
import type { IMailReplyJob } from '../../vacancies/interfaces/mail-reply-job.interface.js';
import type { ISourceBlockedJob } from '../../vacancies/interfaces/source-blocked-job.interface.js';
import type { ISourceCandidateJob } from '../../vacancies/interfaces/source-candidate-job.interface.js';
import type { IVacancyJob } from '../../vacancies/interfaces/vacancy-job.interface.js';
import type { IVacancyMatchJob } from '../../vacancies/interfaces/vacancy-match-job.interface.js';
import { NotificationService } from '../services/notification.service.js';

/**
 * Telegram answers a retry cannot change: a malformed message, a wrong token (401, 404), a chat the bot cannot write to
 *
 * @type {ReadonlySet<number>}
 */
const PERMANENT_TELEGRAM_CODES: ReadonlySet<number> = new Set([400, 401, 403, 404]);

/**
 * Data of any `notify` job
 */
type NotifyJobDataType = Partial<IVacancyJob & IVacancyMatchJob & ISourceBlockedJob & ISourceCandidateJob>;

/**
 * Worker of the `notify` queue: one message at a time, at most one a second — the pace Telegram allows a chat
 */
@Processor('notify', { concurrency: 1, limiter: { max: 1, duration: 1000 } })
export class NotifyConsumer extends QueueWorkerHost {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(NotifyConsumer.name);

  /**
   * @param {NotificationService} notificationService
   * @param {ConfigService<IEnv, true>} configService
   * @param {RedisService} redisService
   */
  constructor(
    private readonly notificationService: NotificationService,
    private readonly configService: ConfigService<IEnv, true>,
    redisService: RedisService
  ) {
    super(redisService);
  }

  /**
   * Send the message of the job
   *
   * @param {Job<NotifyJobDataType, unknown, JobNameEnum>} job
   *
   * @throws {UnrecoverableError} For an unknown job, a missing configuration or a refusal Telegram keeps giving
   * @throws {Error} For a transient failure — retried with backoff
   *
   * @returns {Promise<boolean | number>}
   */
  async handle(job: Job<NotifyJobDataType, unknown, JobNameEnum>): Promise<boolean | number> {
    try {
      return await this.dispatch(job);
    } catch (error) {
      const refusal =
        error instanceof GrammyError && PERMANENT_TELEGRAM_CODES.has(error.error_code)
          ? new Error(`TELEGRAM_REFUSED: ${error.error_code} ${error.description}`)
          : undefined;

      throw toJobError(refusal ?? error, jobErrorOptions(this.configService));
    }
  }

  /**
   * A failed attempt
   *
   * @param {Job | undefined} job
   * @param {Error} error
   *
   * @returns {void}
   */
  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    this.inJobContext(job, () => logJobFailure(this.logger, job, error));
  }

  /**
   * A finished job
   *
   * @param {Job} job
   *
   * @returns {void}
   */
  @OnWorkerEvent('completed')
  onCompleted(job: Job): void {
    this.inJobContext(job, () => this.logger.debug('Notify job completed'));
  }

  /**
   * Run a job by its name
   *
   * @param {Job<NotifyJobDataType, unknown, JobNameEnum>} job
   *
   * @throws {UnrecoverableError} For an unknown job
   *
   * @returns {Promise<boolean | number>}
   */
  private async dispatch(job: Job<NotifyJobDataType, unknown, JobNameEnum>): Promise<boolean | number> {
    const { data } = job;

    switch (job.name) {
      case JobNameEnum.VACANCY_MATCHED:
        return this.notificationService.sendMatch(data.vacancy_match_id ?? 0);
      case JobNameEnum.VACANCY_UNREAD:
        return this.notificationService.sendUnread(data.vacancy_id ?? 0);
      case JobNameEnum.VACANCY_CLOSED:
        return this.notificationService.sendClosed(data.vacancy_id ?? 0);
      case JobNameEnum.VACANCY_CHANGED:
        return this.notificationService.sendChanged(data.vacancy_id ?? 0);
      case JobNameEnum.VACANCY_ACTION_SYNC:
        return this.notificationService.syncActions(data.vacancy_id ?? 0);
      case JobNameEnum.SOURCE_BLOCKED:
        return this.notificationService.sendSourceBlocked(data.source_id ?? 0);

      case JobNameEnum.JOB_MAIL_DISABLED:
        return this.notificationService.sendJobMailDisabled();
      case JobNameEnum.MAIL_REPLY:
        return this.notificationService.sendMailReply(job.data as IMailReplyJob);
      case JobNameEnum.MAIL_REPLAY_SUMMARY:
        return this.notificationService.sendMailReplaySummary(job.data as IMailReplaySummaryJob);
      case JobNameEnum.SOURCE_CANDIDATE:
        return this.notificationService.sendSourceCandidate(data.source_candidate_id ?? 0);
      case JobNameEnum.NOTIFY_PENDING:
        return this.notificationService.queuePending();
      default:
        throw toJobError(new Error(`JOB_NAME_UNKNOWN: ${job.name}`), jobErrorOptions(this.configService));
    }
  }
}
