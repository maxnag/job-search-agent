import { setTimeout } from 'node:timers/promises';

import { WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';

import { isRequestId } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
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
 * duration. A consumer extends it and implements `handle`. It also keeps a stop short: BullMQ closes a worker by
 * waiting for its jobs, a scan or an extraction may run for minutes, and without Redis that wait never ends — the
 * process outlives SIGTERM. The consumers close before BullMQ does: every worker waits for its running jobs until one
 * deadline shared by all of them, `SHUTDOWN_JOB_WAIT_MS` after the stop began, then is closed at once; with Redis
 * gone it is closed at once. A job left running is taken up by the stalled check of the next start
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
   * When the workers stop waiting for their jobs, set by the first worker that closes: the consumers of different
   * modules close one module after another, and a deadline of each would add up
   *
   * @var {number | undefined}
   */
  private static shutdownDeadline: number | undefined;

  /**
   * Opens the logging context of a job
   *
   * @var {RequestContextService}
   */
  @Inject(RequestContextService)
  private readonly requestContext!: RequestContextService;

  /**
   * Settings: how long a stopping worker waits for its jobs
   *
   * @var {ConfigService<IEnv, true>}
   */
  @Inject(ConfigService)
  private readonly hostConfigService!: ConfigService<IEnv, true>;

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
   * Close the worker without waiting for its jobs when Redis is not connected — gone, or not reached yet by a process
   * stopped right after its start — or when its running jobs do not end before the shared deadline; otherwise the
   * worker is paused with no job left, and BullMQ closes it as usual
   *
   * @returns {Promise<void>}
   */
  async onModuleDestroy(): Promise<void> {
    if (!this.redisService.isConnected()) {
      this.hostLogger.warn({ message: 'Redis not connected, worker closed without waiting for its jobs', queue: this.worker.name });
      await this.worker.close(true);

      return;
    }

    if (await this.jobsEndInTime()) {
      return;
    }

    this.hostLogger.warn({
      message: 'Running jobs did not end in time, worker closed without waiting for them',
      queue: this.worker.name,
      wait_ms: this.hostConfigService.get('SHUTDOWN_JOB_WAIT_MS', { infer: true })
    });
    await this.worker.close(true);
  }

  /**
   * Pause the worker and wait for its running jobs until the shared deadline
   *
   * @returns {Promise<boolean>} Whether every running job ended in time
   */
  private async jobsEndInTime(): Promise<boolean> {
    const waitMs = this.hostConfigService.get('SHUTDOWN_JOB_WAIT_MS', { infer: true });

    QueueWorkerHost.shutdownDeadline ??= Date.now() + waitMs;

    const paused = this.worker.pause().then(
      () => true,
      () => false
    );

    return Promise.race([paused, setTimeout(Math.max(QueueWorkerHost.shutdownDeadline - Date.now(), 0), false, { ref: false })]);
  }
}
