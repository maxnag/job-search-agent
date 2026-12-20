import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { BatchObservableResult, ObservableGauge } from '@opentelemetry/api';
import type { JobType, Queue } from 'bullmq';

import { QUEUE_NAMES } from '@job-agent/shared';

import { withTimeout } from '../../../common/helpers/with-timeout.helper.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { MetricsService } from './metrics.service.js';

/**
 * States of the jobs shown; the completed ones are left out — only the last of them are kept, so their number says
 * nothing
 *
 * @type {readonly JobType[]}
 */
const SHOWN_STATES: readonly JobType[] = ['waiting', 'prioritized', 'active', 'delayed', 'failed'];

/**
 * States of a job ready to run that no worker has taken
 *
 * @type {readonly JobType[]}
 */
const READY_STATES: readonly JobType[] = ['waiting', 'prioritized'];

/**
 * Longest a queue may answer — 2 seconds: the queues wait for Redis without a limit of their own
 *
 * @type {number}
 */
const QUEUE_ANSWER_TIMEOUT_MS = 2000;

/**
 * Milliseconds in a second — the unit of time in Prometheus
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * Depth of every queue and how long its oldest ready job has waited
 */
@Injectable()
export class QueueMetrics implements OnModuleInit {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(QueueMetrics.name);

  /**
   * @param {MetricsService} metricsService
   * @param {RedisService} redisService
   * @param {ModuleRef} moduleRef
   */
  constructor(
    private readonly metricsService: MetricsService,
    private readonly redisService: RedisService,
    private readonly moduleRef: ModuleRef
  ) {}

  /**
   * Create the instruments; their values are read at every sending
   *
   * @returns {void}
   */
  onModuleInit(): void {
    const { meter } = this.metricsService;
    const depth = meter.createObservableGauge('job_agent.queue.jobs', { description: 'Jobs of a queue by state' });
    const oldest = meter.createObservableGauge('job_agent.queue.oldest_ready_age', {
      description: 'How long the oldest job ready to run has waited',
      unit: 's'
    });
    const queues = QUEUE_NAMES.map(name => this.moduleRef.get<Queue>(getQueueToken(name), { strict: false }));

    meter.addBatchObservableCallback(
      async result => {
        await Promise.all(queues.map(async queue => this.observeQueue(queue, result, { depth, oldest })));
      },
      [depth, oldest]
    );
  }

  /**
   * Read one queue. Without an answer its values are `NaN`, a gap in the charts: the SDK would otherwise send the last
   * ones again and again, and a queue that nobody can read would look healthy
   *
   * @param {Queue} queue
   * @param {BatchObservableResult} result
   * @param {{ depth: ObservableGauge, oldest: ObservableGauge }} gauges
   *
   * @returns {Promise<void>}
   */
  private async observeQueue(
    queue: Queue,
    result: BatchObservableResult,
    gauges: Readonly<Record<'depth' | 'oldest', ObservableGauge>>
  ): Promise<void> {
    try {
      if (!this.redisService.isConnected()) {
        throw new Error('Redis is not connected');
      }

      const [counts, ageMs] = await withTimeout(
        async () => Promise.all([queue.getJobCounts(...SHOWN_STATES), this.oldestReadyAgeMs(queue)]),
        QUEUE_ANSWER_TIMEOUT_MS
      );

      for (const [state, count] of Object.entries(counts)) {
        result.observe(gauges.depth, count, { queue: queue.name, state });
      }

      result.observe(gauges.oldest, ageMs / SECOND_MS, { queue: queue.name });
    } catch (error) {
      SHOWN_STATES.forEach(state => {
        result.observe(gauges.depth, Number.NaN, { queue: queue.name, state });
      });
      result.observe(gauges.oldest, Number.NaN, { queue: queue.name });
      this.logger.debug({ message: 'Queue not measured', queue: queue.name, reason: error instanceof Error ? error.message : 'unknown' });
    }
  }

  /**
   * How long the oldest ready job has waited since it could run; zero when none waits
   *
   * @param {Queue} queue
   *
   * @returns {Promise<number>}
   */
  private async oldestReadyAgeMs(queue: Queue): Promise<number> {
    const jobs = await Promise.all(READY_STATES.map(async state => queue.getJobs([state], 0, 0, true)));
    const ages = jobs.flat().map(job => Date.now() - job.timestamp - job.delay);

    return Math.max(0, ...ages);
  }
}
