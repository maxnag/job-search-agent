import { WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';

import { RedisService } from '../../redis/services/redis.service.js';

/**
 * A queue consumer whose every log line carries its job — `queue`, `job_name`, `job_id` — whichever class writes it,
 * and that lets the API stop when Redis is gone. BullMQ closes a worker by waiting for its jobs, and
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
   * Opens the logging context of a job
   *
   * @var {PinoLogger}
   */
  @Inject(PinoLogger)
  private readonly pinoLogger!: PinoLogger;

  /**
   * @param {RedisService} redisService
   */
  protected constructor(private readonly redisService: RedisService) {
    super();
  }

  /**
   * Run a job inside its logging context
   *
   * @param {Job} job
   *
   * @returns {Promise<unknown>}
   */
  async process(job: Job): Promise<unknown> {
    return this.inJobContext(job, async () => this.handle(job));
  }

  /**
   * Run a job — what the consumer does with it
   *
   * @param {Job} job
   *
   * @returns {Promise<unknown>}
   */
  abstract handle(job: Job): Promise<unknown>;

  /**
   * Run code whose log lines carry the job: the job itself, or an event of the worker about it
   *
   * @param {Job | undefined} job
   * @param {() => T} run
   *
   * @returns {T}
   */
  protected inJobContext<T>(job: Job | undefined, run: () => T): T {
    if (job === undefined) {
      return run();
    }

    return this.pinoLogger.runInContext(run, { bindings: { queue: job.queueName, job_name: job.name, job_id: job.id } });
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
