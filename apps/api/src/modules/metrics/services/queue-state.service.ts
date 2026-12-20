import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { JobType, Queue } from 'bullmq';

import { QUEUE_NAMES, type QueueNameEnum } from '@job-agent/shared';

import { withTimeout } from '../../../common/helpers/with-timeout.helper.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { QUEUE_STATES } from '../constants/queue-states.constants.js';
import type { IQueueState } from '../interfaces/queue-state.interface.js';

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
 * Reads the depth of every queue and how long its oldest ready job has waited
 */
@Injectable()
export class QueueStateService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(QueueStateService.name);

  /**
   * @param {RedisService} redisService
   * @param {ModuleRef} moduleRef
   */
  constructor(
    private readonly redisService: RedisService,
    private readonly moduleRef: ModuleRef
  ) {}

  /**
   * Every queue, in pipeline order; one that cannot be read has neither counts nor a wait
   *
   * @returns {Promise<IQueueState[]>}
   */
  async readAll(): Promise<IQueueState[]> {
    return Promise.all(QUEUE_NAMES.map(async name => this.read(name)));
  }

  /**
   * Read one queue; a failure is a detail of the moment — the next reading follows soon
   *
   * @param {QueueNameEnum} name
   *
   * @returns {Promise<IQueueState>}
   */
  private async read(name: QueueNameEnum): Promise<IQueueState> {
    try {
      if (!this.redisService.isConnected()) {
        throw new Error('Redis is not connected');
      }

      const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
      const [counts, oldestReadyMs] = await withTimeout(
        async () => Promise.all([queue.getJobCounts(...QUEUE_STATES), this.oldestReadyMs(queue)]),
        QUEUE_ANSWER_TIMEOUT_MS
      );

      return { queue: name, counts: counts as IQueueState['counts'], oldestReadyMs };
    } catch (error) {
      this.logger.debug({ message: 'Queue not measured', queue: name, reason: error instanceof Error ? error.message : 'unknown' });

      return { queue: name };
    }
  }

  /**
   * How long the oldest ready job has waited since it could run; zero when none waits
   *
   * @param {Queue} queue
   *
   * @returns {Promise<number>}
   */
  private async oldestReadyMs(queue: Queue): Promise<number> {
    const jobs = await Promise.all(READY_STATES.map(async state => queue.getJobs([state], 0, 0, true)));
    const ages = jobs.flat().map(job => Date.now() - job.timestamp - job.delay);

    return Math.max(0, ...ages);
  }
}
