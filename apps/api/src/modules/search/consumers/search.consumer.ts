import { OnWorkerEvent, Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';

import { JobNameEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import type { IDiscoveryJobResult } from '../../discovery/interfaces/discovery-job-result.interface.js';
import { DiscoveryOrchestrator } from '../../discovery/services/discovery.orchestrator.js';
import { QueueWorkerHost } from '../../queues/consumers/queue-worker.host.js';
import { jobErrorOptions, toJobError } from '../../queues/helpers/job-error.helper.js';
import { logJobFailure } from '../../queues/helpers/job-failure.helper.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { toDiscoveryJobResult, toSourceScanJobResult } from '../helpers/scan-job-result.helper.js';
import type { IScanSourceJob } from '../interfaces/scan-source-job.interface.js';
import type { ISourceScanJobResult } from '../interfaces/source-scan-job-result.interface.js';
import { SourceScanOrchestrator } from '../services/source-scan.orchestrator.js';

/**
 * Worker of the `search` queue, one job at a time: the schedule's fan-out, the scan of each source and the discovery
 * of company boards
 */
@Processor('search', { concurrency: 1 })
export class SearchConsumer extends QueueWorkerHost {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SearchConsumer.name);

  /**
   * @param {SourceScanOrchestrator} sourceScanOrchestrator
   * @param {DiscoveryOrchestrator} discoveryOrchestrator
   * @param {ConfigService<IEnv, true>} configService
   * @param {RedisService} redisService
   */
  constructor(
    private readonly sourceScanOrchestrator: SourceScanOrchestrator,
    private readonly discoveryOrchestrator: DiscoveryOrchestrator,
    private readonly configService: ConfigService<IEnv, true>,
    redisService: RedisService
  ) {
    super(redisService);
  }

  /**
   * Run a job by its name
   *
   * @param {Job<IScanSourceJob, unknown, JobNameEnum>} job
   *
   * @throws {UnrecoverableError} For an unknown job or a permanent failure — no retry
   * @throws {Error} For a transient failure — retried with backoff
   *
   * @returns {Promise<ISourceScanJobResult | IDiscoveryJobResult | number>}
   */
  async handle(job: Job<IScanSourceJob, unknown, JobNameEnum>): Promise<ISourceScanJobResult | IDiscoveryJobResult | number> {
    try {
      if (job.name === JobNameEnum.SCAN_SOURCES) {
        return await this.sourceScanOrchestrator.queueScans();
      }

      if (job.name === JobNameEnum.SCAN_SOURCE) {
        return toSourceScanJobResult(await this.sourceScanOrchestrator.scan({ sourceId: job.data.source_id, force: job.data.force }));
      }

      if (job.name === JobNameEnum.DISCOVER_SOURCES) {
        return toDiscoveryJobResult(await this.discoveryOrchestrator.discover(false));
      }
    } catch (error) {
      throw toJobError(error, jobErrorOptions(this.configService));
    }

    throw toJobError(new Error(`JOB_NAME_UNKNOWN: ${job.name}`), jobErrorOptions(this.configService));
  }

  /**
   * A failed attempt: a warning while retries remain, an error once the job is given up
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
    this.inJobContext(job, () => this.logger.debug('Search job completed'));
  }
}
