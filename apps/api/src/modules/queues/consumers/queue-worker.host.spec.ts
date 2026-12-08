import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import type { Job, Worker } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import type { RequestContextService } from '../../logging/services/request-context.service.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { QueueWorkerHost } from './queue-worker.host.js';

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
 * A job of the extract queue
 *
 * @param {object} data
 *
 * @returns {DeepMocked<Job>}
 */
function jobWith(data: object): DeepMocked<Job> {
  return createMock<Job>({ queueName: 'extract', name: 'extract-vacancy', id: '42', data });
}

const BINDINGS = { queue: 'extract', job_name: 'extract-vacancy', job_id: '42' };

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
    Object.assign(subjectUnderTest, { _worker: worker, requestContext });
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('leaves the worker to BullMQ while Redis is connected — its jobs finish first', async () => {
    redis.isConnected.mockReturnValue(true);

    await subjectUnderTest.onModuleDestroy();

    expect(worker.close).not.toHaveBeenCalled();
  });

  it('closes the worker without waiting for its jobs when Redis is not connected', async () => {
    redis.isConnected.mockReturnValue(false);

    await subjectUnderTest.onModuleDestroy();

    expect(worker.close).toHaveBeenCalledWith(true);
  });

  describe('logging context of a job', () => {
    it('runs a job queued from a chain under the request id of that chain, with its queue, name and id', async () => {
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

    it('runs the job only from inside its context', async () => {
      requestContext.run.mockImplementation(() => undefined);

      await subjectUnderTest.process(jobWith({ request_id: REQUEST_ID }));

      expect(subjectUnderTest.work).not.toHaveBeenCalled();
    });

    it('reports an event about a job inside the context of that job', () => {
      expect(subjectUnderTest.report(jobWith({ request_id: REQUEST_ID }), () => 'reported')).toBe('reported');
      expect(requestContext.run).toHaveBeenCalledWith(expect.any(Function), { requestId: REQUEST_ID, bindings: BINDINGS });
    });

    it('reports an event without a job outside any job context', () => {
      expect(subjectUnderTest.report(undefined, () => 'reported')).toBe('reported');
      expect(requestContext.run).not.toHaveBeenCalled();
    });
  });
});
