import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import type { Job, Worker } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import type { RequestContextService } from '../../logging/services/request-context.service.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { QueueWorkerHost } from './queue-worker.host.js';

const timers = vi.hoisted(() => ({ setTimeout: vi.fn(async () => new Promise<boolean>(() => undefined)) }));

vi.mock('node:timers/promises', () => timers);

/**
 * A consumer of a queue as the app has them
 */
class TestConsumer extends QueueWorkerHost {
  /**
   * @param {RedisService} redisService
   */
  constructor(redisService: RedisService) {
    super(redisService);
  }

  /**
   * What the job runs
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly work = vi.fn(async () => Promise.resolve('done'));

  /**
   * A job runs its work
   *
   * @returns {Promise<unknown>}
   */
  async handle(): Promise<unknown> {
    return this.work();
  }

  /**
   * An event of the worker about a job, as `onFailed` and `onCompleted` report it
   *
   * @param {Job | undefined} job
   * @param {() => string} report
   *
   * @returns {string}
   */
  report(job: Job | undefined, report: () => string): string {
    return this.inJobContext(job, report);
  }
}

const REQUEST_ID = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

/**
 * A job of the extract queue after the given attempts
 *
 * @param {object} data
 * @param {number} attemptsMade
 *
 * @returns {DeepMocked<Job>}
 */
function jobWith(data: object, attemptsMade = 0): DeepMocked<Job> {
  return createMock<Job>({ queueName: 'extract', name: 'extract-vacancy', id: '42', data, attemptsMade });
}

const BINDINGS = { queue: 'extract', job_name: 'extract-vacancy', job_id: '42', job_attempt: 1 };

/** 10 seconds */
const WAIT_MS = 10_000;

describe('QueueWorkerHost (unit)', () => {
  let redis: DeepMocked<RedisService>;
  let worker: DeepMocked<Worker>;
  let subjectUnderTest: TestConsumer;
  let requestContext: DeepMocked<RequestContextService>;

  beforeEach(() => {
    redis = createMock<RedisService>();
    worker = createMock<Worker>({ name: 'search' });
    worker.close.mockResolvedValue(undefined);
    requestContext = createRequestContextMock();
    subjectUnderTest = new TestConsumer(redis);
    Object.assign(subjectUnderTest, {
      _worker: worker,
      requestContext,
      hostConfigService: createConfigMock({ SHUTDOWN_JOB_WAIT_MS: WAIT_MS })
    });
    Object.assign(QueueWorkerHost, { shutdownDeadline: undefined });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    timers.setTimeout.mockClear();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('pauses the worker until its jobs end and leaves the closing to BullMQ when they end in time', async () => {
    redis.isConnected.mockReturnValue(true);
    worker.pause.mockResolvedValue(undefined);

    await subjectUnderTest.onModuleDestroy();

    expect(worker.pause).toHaveBeenCalledWith();
    expect(worker.close).not.toHaveBeenCalled();
  });

  it('closes the worker without waiting once SHUTDOWN_JOB_WAIT_MS has passed and a job still runs', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    redis.isConnected.mockReturnValue(true);
    worker.pause.mockReturnValue(new Promise(() => undefined));
    timers.setTimeout.mockResolvedValueOnce(false);

    await subjectUnderTest.onModuleDestroy();

    expect(timers.setTimeout).toHaveBeenCalledWith(WAIT_MS, false, { ref: false });
    expect(worker.close).toHaveBeenCalledWith(true);
    expect(warn).toHaveBeenCalledWith({
      message: 'Running jobs did not end in time, worker closed without waiting for them',
      queue: 'search',
      wait_ms: WAIT_MS
    });
  });

  it('closes the worker without waiting when pausing it fails', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    redis.isConnected.mockReturnValue(true);
    worker.pause.mockRejectedValue(new Error('Connection is closed'));

    await subjectUnderTest.onModuleDestroy();

    expect(worker.close).toHaveBeenCalledWith(true);
  });

  it('gives every worker one deadline: a worker closed later waits only for what is left of it', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);

    redis.isConnected.mockReturnValue(true);
    worker.pause.mockResolvedValue(undefined);

    await subjectUnderTest.onModuleDestroy();

    const later = new TestConsumer(redis);

    Object.assign(later, { _worker: worker, hostConfigService: createConfigMock({ SHUTDOWN_JOB_WAIT_MS: WAIT_MS }) });
    now.mockReturnValue(1_000_000 + 4000);

    await later.onModuleDestroy();

    expect(timers.setTimeout).toHaveBeenLastCalledWith(WAIT_MS - 4000, false, { ref: false });

    now.mockReturnValue(1_000_000 + WAIT_MS + 1);

    await later.onModuleDestroy();

    expect(timers.setTimeout).toHaveBeenLastCalledWith(0, false, { ref: false });
  });

  it('closes the worker without waiting for its jobs when Redis is not connected', async () => {
    redis.isConnected.mockReturnValue(false);

    await subjectUnderTest.onModuleDestroy();

    expect(worker.close).toHaveBeenCalledWith(true);
  });

  describe('logging context of a job', () => {
    it('runs a job queued from a chain under the request id of that chain, with its queue, name, id and attempt', async () => {
      const job = jobWith({ vacancy_id: 7, request_id: REQUEST_ID });

      await expect(subjectUnderTest.process(job)).resolves.toBe('done');

      expect(requestContext.run).toHaveBeenCalledWith(expect.any(Function), { requestId: REQUEST_ID, bindings: BINDINGS });
      expect(job.updateData).not.toHaveBeenCalled();
    });

    it('gives a job a schedule queued a request id of its own and keeps it in its data for a retry', async () => {
      const job = jobWith({ vacancy_id: 7 });

      job.updateData.mockImplementation(async (data: object) => {
        Object.assign(job, { data });

        return Promise.resolve();
      });

      await subjectUnderTest.process(job);

      const [[stored]] = job.updateData.mock.calls as [[{ vacancy_id: number; request_id: string }]];

      expect(stored).toEqual({ vacancy_id: 7, request_id: expect.stringMatching(/^[\da-f-]{36}$/) as string });
      expect(requestContext.run).toHaveBeenCalledWith(expect.any(Function), { requestId: stored.request_id, bindings: BINDINGS });
    });

    it('counts the attempt a job runs as the attempts made plus one', async () => {
      await subjectUnderTest.process(jobWith({ request_id: REQUEST_ID }, 2));

      expect(requestContext.run).toHaveBeenCalledWith(expect.any(Function), {
        requestId: REQUEST_ID,
        bindings: { ...BINDINGS, job_attempt: 3 }
      });
    });

    it('gives a job whose request id is not a UUID a new one', async () => {
      const job = jobWith({ request_id: 'chain-of-a-job' });

      await subjectUnderTest.process(job);

      expect(job.updateData).toHaveBeenCalledWith({ request_id: expect.stringMatching(/^[\da-f-]{36}$/) as string });
    });

    it('ends a job that succeeded with one info line of its duration, under the class of the consumer', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      vi.spyOn(performance, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1234.6);

      await expect(subjectUnderTest.process(jobWith({ request_id: REQUEST_ID }))).resolves.toBe('done');

      expect(log).toHaveBeenCalledWith({ message: 'Job completed', duration_ms: 235 });
      expect(log.mock.contexts[0]).toMatchObject({ context: 'TestConsumer' });
    });

    it('writes no completion line for a job that failed — logJobFailure logs it', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      subjectUnderTest.work.mockRejectedValueOnce(new Error('timeout'));

      await expect(subjectUnderTest.process(jobWith({ request_id: REQUEST_ID }))).rejects.toThrow('timeout');
      expect(log).not.toHaveBeenCalled();
    });

    it('runs the job only from inside its context', async () => {
      requestContext.run.mockImplementation(() => undefined);

      await subjectUnderTest.process(jobWith({ request_id: REQUEST_ID }));

      expect(subjectUnderTest.work).not.toHaveBeenCalled();
    });

    it('reports an event about a job inside the context of that job', () => {
      expect(subjectUnderTest.report(jobWith({ request_id: REQUEST_ID }), () => 'reported')).toBe('reported');
      expect(requestContext.run).toHaveBeenCalledWith(expect.any(Function), { requestId: REQUEST_ID, bindings: BINDINGS });
    });

    it('reports an event under the attempt that has ended, BullMQ having counted it already', () => {
      subjectUnderTest.report(jobWith({ request_id: REQUEST_ID }, 2), () => 'reported');

      expect(requestContext.run).toHaveBeenCalledWith(expect.any(Function), {
        requestId: REQUEST_ID,
        bindings: { ...BINDINGS, job_attempt: 2 }
      });
    });

    it('reports an event without a job outside any job context', () => {
      expect(subjectUnderTest.report(undefined, () => 'reported')).toBe('reported');
      expect(requestContext.run).not.toHaveBeenCalled();
    });
  });
});
