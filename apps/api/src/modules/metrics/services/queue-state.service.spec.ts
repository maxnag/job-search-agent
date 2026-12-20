import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { getQueueToken } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Job, Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QUEUE_NAMES, QueueNameEnum } from '@job-agent/shared';

import { RedisService } from '../../redis/services/redis.service.js';
import type { IQueueState } from '../interfaces/queue-state.interface.js';
import { QueueStateService } from './queue-state.service.js';

const NOW = new Date('2026-12-20T10:00:00Z');
const COUNTS = { waiting: 2, prioritized: 0, active: 1, delayed: 3, failed: 4 };

describe('QueueStateService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: QueueStateService;
  let redisService: DeepMocked<RedisService>;
  let queues: Map<QueueNameEnum, DeepMocked<Queue>>;

  /**
   * State of one queue
   *
   * @param {QueueNameEnum} name
   *
   * @returns {Promise<IQueueState | undefined>}
   */
  async function stateOf(name: QueueNameEnum): Promise<IQueueState | undefined> {
    return (await subjectUnderTest.readAll()).find(({ queue }) => queue === name);
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    redisService = createMock<RedisService>();
    redisService.isConnected.mockReturnValue(true);
    queues = new Map(
      QUEUE_NAMES.map(name => {
        const queue = createMock<Queue>({ name });

        queue.getJobCounts.mockResolvedValue(COUNTS);
        queue.getJobs.mockResolvedValue([]);

        return [name, queue];
      })
    );
    moduleFixture = await Test.createTestingModule({
      providers: [
        QueueStateService,
        { provide: RedisService, useValue: redisService },
        ...[...queues].map(([name, queue]) => ({ provide: getQueueToken(name), useValue: queue }))
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(QueueStateService);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('reads every queue in pipeline order, with no wait when no job is ready', async () => {
    await expect(subjectUnderTest.readAll()).resolves.toEqual(QUEUE_NAMES.map(queue => ({ queue, counts: COUNTS, oldestReadyMs: 0 })));
  });

  it('counts the wait of the oldest ready job from the moment it could run', async () => {
    const waiting = { timestamp: NOW.getTime() - 60_000, delay: 0 } as Job;
    const prioritized = { timestamp: NOW.getTime() - 100_000, delay: 10_000 } as Job;

    queues
      .get(QueueNameEnum.EXTRACT)
      ?.getJobs.mockImplementation(async types => Promise.resolve([types?.includes('waiting') ? waiting : prioritized]));

    expect((await stateOf(QueueNameEnum.EXTRACT))?.oldestReadyMs).toBe(90_000);
  });

  it('asks no queue while Redis is not connected', async () => {
    redisService.isConnected.mockReturnValue(false);

    await expect(subjectUnderTest.readAll()).resolves.toEqual(QUEUE_NAMES.map(queue => ({ queue })));
    expect(queues.get(QueueNameEnum.SEARCH)?.getJobCounts).not.toHaveBeenCalled();
  });

  it('gives nothing only for the queue that fails', async () => {
    queues.get(QueueNameEnum.NOTIFY)?.getJobCounts.mockRejectedValue(new Error('Connection is closed'));

    expect(await stateOf(QueueNameEnum.NOTIFY)).toEqual({ queue: 'notify' });
    expect((await stateOf(QueueNameEnum.SEARCH))?.counts).toEqual(COUNTS);
  });
});
