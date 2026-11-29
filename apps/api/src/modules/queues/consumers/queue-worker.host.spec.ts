import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import type { Worker } from 'bullmq';
import { beforeEach, describe, expect, it } from 'vitest';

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
   * A job does nothing
   *
   * @returns {Promise<void>}
   */
  async process(): Promise<void> {
    return Promise.resolve();
  }
}

describe('QueueWorkerHost (unit)', () => {
  let redis: DeepMocked<RedisService>;
  let worker: DeepMocked<Worker>;
  let subjectUnderTest: TestConsumer;

  beforeEach(() => {
    redis = createMock<RedisService>();
    worker = createMock<Worker>({ name: 'search' });
    worker.close.mockResolvedValue(undefined);
    subjectUnderTest = new TestConsumer(redis);
    Object.assign(subjectUnderTest, { _worker: worker });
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
});
