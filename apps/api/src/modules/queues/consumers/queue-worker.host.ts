import { WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Job } from 'bullmq';

import { isRequestId } from '@job-agent/shared';

import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { RedisService } from '../../redis/services/redis.service.js';

/**
 * Request id the data of a job carries, if any
 *
 * @param {Job} job
 *
 * @returns {string | undefined}
 */
function requestIdOf(job: Job): string | undefined {
  const requestId: unknown = (job.data as IJobTraceData | undefined)?.request_id;

  return isRequestId(requestId) ? requestId : undefined;
}

/**
 * Fields of a job every line inside it carries
 *
 * @param {Job} job
 * @param {number} attempt Number of the attempt, from 1
 *
 * @returns {Record<string, unknown>}
 */
function jobBindings(job: Job, attempt: number): Record<string, unknown> {
  return { queue: job.queueName, job_name: job.name, job_id: job.id, job_attempt: attempt };
}

/**
 * A queue consumer whose every line carries its job — `queue`, `job_name`, `job_id`, `job_attempt` — and the request
 * id of the chain that queued it, whichever class writes the line. A job that succeeds ends with one line of its
 * duration. A consumer extends it and implements `handle`. It also lets the API stop when Redis is gone: BullMQ
 * closes a worker by waiting for its jobs, and without Redis that wait never ends — the process outlives SIGTERM. The
 * consumers close before BullMQ does: with Redis gone the worker is closed at once, its running job is left to the
 * stalled check of the next start
 */
export abstract class QueueWorkerHost extends WorkerHost implements OnModuleDestroy {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly hostLogger = new Logger(QueueWorkerHost.name);

  /**
   * Logger of the consumer: the line that ends a job carries the class of the consumer as its `context`
   *
   * @var {Logger}
   */
  private readonly jobLogger = new Logger(this.constructor.name);

  /**
   * Opens the logging context of a job
   *
   * @var {RequestContextService}
   */
  @Inject(RequestContextService)
  private readonly requestContext!: RequestContextService;

  /**
   * @param {RedisService} redisService
   */
  protected constructor(private readonly redisService: RedisService) {
    super();
  }

  /**
   * Run a job inside its logging context, under the request id of the chain that queued it. A job queued without one,
   * by a schedule, starts a chain of its own and keeps it in its data, so a retry goes on with it
   *
   * @param {Job} job
   *
   * @returns {Promise<unknown>}
   */
  async process(job: Job): Promise<unknown> {
    if (requestIdOf(job) === undefined) {
      await job.updateData({ ...(job.data as object), request_id: crypto.randomUUID() });
    }

    return this.runInJob(job, job.attemptsMade + 1, async () => this.handleTimed(job));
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
   * Run the handler of a worker event about an attempt that has ended (`failed`, `completed`): its lines carry the job
   * and that attempt. BullMQ has counted the attempt by then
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

    return this.runInJob(job, Math.max(job.attemptsMade, 1), run);
  }

  /**
   * Run a job and end it with one line of its duration, `info`: a failed attempt is logged by `logJobFailure`
   *
   * @param {Job} job
   *
   * @returns {Promise<unknown>}
   */
  private async handleTimed(job: Job): Promise<unknown> {
    const started = performance.now();
    const result = await this.handle(job);

    this.jobLogger.log({ message: 'Job completed', duration_ms: Math.round(performance.now() - started) });

    return result;
  }

  /**
   * Run code whose lines carry the job, the given attempt and the request id of its chain
   *
   * @param {Job} job
   * @param {number} attempt
   * @param {() => T} run
   *
   * @returns {T}
   */
  private runInJob<T>(job: Job, attempt: number, run: () => T): T {
    return this.requestContext.run(run, { requestId: requestIdOf(job), bindings: jobBindings(job, attempt) });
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
