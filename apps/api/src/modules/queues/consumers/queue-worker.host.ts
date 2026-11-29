import { WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnModuleDestroy } from '@nestjs/common';

import { RedisService } from '../../redis/services/redis.service.js';

/**
 * A queue consumer that lets the API stop when Redis is gone. BullMQ closes a worker by waiting for its jobs, and
 * without Redis that wait never ends — the process outlives SIGTERM. The consumers close before BullMQ does: with
 * Redis gone the worker is closed at once, its running job is left to the stalled check of the next start
 */
export abstract class QueueWorkerHost extends WorkerHost implements OnModuleDestroy {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly hostLogger = new Logger(QueueWorkerHost.name);

  /**
   * @param {RedisService} redisService
   */
  protected constructor(private readonly redisService: RedisService) {
    super();
  }

  /**
   * With Redis not connected — gone, or not reached yet by a process stopped right after its start — close the worker
   * without waiting for its jobs; with Redis connected, BullMQ closes it as usual
   *
   * @returns {Promise<void>}
   */
  async onModuleDestroy(): Promise<void> {
    if (this.redisService.isConnected()) {
      return;
    }

    this.hostLogger.warn({ message: 'Redis not connected, worker closed without waiting for its jobs', queue: this.worker.name });
    await this.worker.close(true);
  }
}
