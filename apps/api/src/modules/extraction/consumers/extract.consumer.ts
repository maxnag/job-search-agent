import { OnWorkerEvent, Processor } from '@nestjs/bullmq';
import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';

import { JobNameEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { QueueWorkerHost } from '../../queues/consumers/queue-worker.host.js';
import { jobErrorOptions, toJobError } from '../../queues/helpers/job-error.helper.js';
import { logJobFailure } from '../../queues/helpers/job-failure.helper.js';
import { RedisService } from '../../redis/services/redis.service.js';
import type { IExtractVacancyJob } from '../../vacancies/interfaces/extract-vacancy-job.interface.js';
import { toVacancyExtractionJobResult } from '../helpers/extraction-job-result.helper.js';
import type { IVacancyExtractionJobResult } from '../interfaces/vacancy-extraction-job-result.interface.js';
import { VacancyExtractionOrchestrator } from '../services/vacancy-extraction.orchestrator.js';

/**
 * Worker of the `extract` queue; its concurrency is `EXTRACT_CONCURRENCY` — 1 for Ollama, more for the cloud
 */
@Processor('extract')
export class ExtractConsumer extends QueueWorkerHost implements OnApplicationBootstrap {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ExtractConsumer.name);

  /**
   * @param {VacancyExtractionOrchestrator} vacancyExtractionOrchestrator
   * @param {ConfigService<IEnv, true>} configService
   * @param {RedisService} redisService
   */
  constructor(
    private readonly vacancyExtractionOrchestrator: VacancyExtractionOrchestrator,
    private readonly configService: ConfigService<IEnv, true>,
    redisService: RedisService
  ) {
    super(redisService);
  }

  /**
   * Set the concurrency from the environment — a decorator argument cannot read the configuration
   *
   * @returns {void}
   */
  onApplicationBootstrap(): void {
    this.worker.concurrency = this.configService.get('EXTRACT_CONCURRENCY', { infer: true });
  }

  /**
   * Extract the vacancy of the job
   *
   * @param {Job<IExtractVacancyJob, unknown, JobNameEnum>} job
   *
   * @throws {UnrecoverableError} For an unknown job or a permanent failure — no retry
   * @throws {Error} For a transient failure — retried with backoff
   *
   * @returns {Promise<IVacancyExtractionJobResult>}
   */
  async handle(job: Job<IExtractVacancyJob, unknown, JobNameEnum>): Promise<IVacancyExtractionJobResult> {
    if (job.name !== JobNameEnum.EXTRACT_VACANCY) {
      throw toJobError(new Error(`JOB_NAME_UNKNOWN: ${job.name}`), jobErrorOptions(this.configService));
    }

    try {
      const { vacancy_id: vacancyId, source_id: sourceId, force } = job.data;

      return toVacancyExtractionJobResult(await this.vacancyExtractionOrchestrator.extract(vacancyId, { sourceId, force }));
    } catch (error) {
      throw toJobError(error, jobErrorOptions(this.configService));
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
    this.inJobContext(job, () => this.logger.debug('Extract job completed'));
  }
}
