import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import type { Job, Worker } from 'bullmq';
import type { PinoLogger } from 'nestjs-pino';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createPinoLoggerMock } from '../../../../test/pino-logger.mock.js';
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

const JOB = { queueName: 'extract', name: 'extract-vacancy', id: '42' } as Job;

describe('QueueWorkerHost (unit)', () => {
  let redis: DeepMocked<RedisService>;
  let worker: DeepMocked<Worker>;
  let subjectUnderTest: TestConsumer;
  let pinoLogger: DeepMocked<PinoLogger>;

  beforeEach(() => {
    redis = createMock<RedisService>();
    worker = createMock<Worker>({ name: 'search' });
    worker.close.mockResolvedValue(undefined);
    pinoLogger = createPinoLoggerMock();
    subjectUnderTest = new TestConsumer(redis);
    Object.assign(subjectUnderTest, { _worker: worker, pinoLogger });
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
    it('runs the job inside a context that names its queue, name and id', async () => {
      await expect(subjectUnderTest.process(JOB)).resolves.toBe('done');

      expect(pinoLogger.runInContext).toHaveBeenCalledWith(expect.any(Function), {
        bindings: { queue: 'extract', job_name: 'extract-vacancy', job_id: '42' }
      });
    });

    it('runs the job only from inside its context', async () => {
      pinoLogger.runInContext.mockImplementation(() => undefined);

      await subjectUnderTest.process(JOB);

      expect(subjectUnderTest.work).not.toHaveBeenCalled();
    });

    it('reports an event about a job inside the context of that job', () => {
      expect(subjectUnderTest.report(JOB, () => 'reported')).toBe('reported');
      expect(pinoLogger.runInContext).toHaveBeenCalledWith(expect.any(Function), {
        bindings: { queue: 'extract', job_name: 'extract-vacancy', job_id: '42' }
      });
    });

    it('reports an event without a job outside any job context', () => {
      expect(subjectUnderTest.report(undefined, () => 'reported')).toBe('reported');
      expect(pinoLogger.runInContext).not.toHaveBeenCalled();
    });
  });
});
