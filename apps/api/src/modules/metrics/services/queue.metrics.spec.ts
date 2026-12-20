import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { getQueueToken } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import type { BatchObservableCallback, Meter, ObservableGauge } from '@opentelemetry/api';
import type { Job, Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QUEUE_NAMES, QueueNameEnum } from '@job-agent/shared';

import { RedisService } from '../../redis/services/redis.service.js';
import { MetricsService } from './metrics.service.js';
import { QueueMetrics } from './queue.metrics.js';

const NOW = new Date('2026-12-20T10:00:00Z');
const COUNTS = { waiting: 2, prioritized: 0, active: 1, delayed: 3, failed: 4 };

describe('QueueMetrics (unit)', () => {
  const depth = { id: 'depth' } as unknown as ObservableGauge;
  const oldest = { id: 'oldest' } as unknown as ObservableGauge;
  let moduleFixture: TestingModule;
  let subjectUnderTest: QueueMetrics;
  let redisService: DeepMocked<RedisService>;
  let queues: Map<QueueNameEnum, DeepMocked<Queue>>;
  let measure: BatchObservableCallback;

  /**
   * Values observed for one queue
   *
   * @param {QueueNameEnum} name
   *
   * @returns {Promise<unknown[][]>}
   */
  async function observed(name: QueueNameEnum): Promise<unknown[][]> {
    const observe = vi.fn();

    await measure({ observe });

    return observe.mock.calls.filter(([, , labels]) => (labels as { queue: string }).queue === (name as string));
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

    const meter = createMock<Meter>({
      createObservableGauge: (name: string) => (name === 'job_agent.queue.jobs' ? depth : oldest),
      addBatchObservableCallback: (callback: BatchObservableCallback) => {
        measure = callback;
      }
    });

    moduleFixture = await Test.createTestingModule({
      providers: [
        QueueMetrics,
        { provide: MetricsService, useValue: { meter } },
        { provide: RedisService, useValue: redisService },
        ...[...queues].map(([name, queue]) => ({ provide: getQueueToken(name), useValue: queue }))
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(QueueMetrics);
    subjectUnderTest.onModuleInit();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('observes the jobs of a queue by state, and no wait when none is ready', async () => {
    expect(await observed(QueueNameEnum.SEARCH)).toEqual([
      ...Object.entries(COUNTS).map(([state, count]) => [depth, count, { queue: 'search', state }]),
      [oldest, 0, { queue: 'search' }]
    ]);
  });

  it('counts the wait of the oldest ready job in seconds, from the moment it could run', async () => {
    const waiting = { timestamp: NOW.getTime() - 60_000, delay: 0 } as Job;
    const prioritized = { timestamp: NOW.getTime() - 100_000, delay: 10_000 } as Job;

    queues
      .get(QueueNameEnum.EXTRACT)
      ?.getJobs.mockImplementation(async types => Promise.resolve([types?.includes('waiting') ? waiting : prioritized]));

    expect((await observed(QueueNameEnum.EXTRACT)).at(-1)).toEqual([oldest, 90, { queue: 'extract' }]);
  });

  it('leaves a gap and asks no queue while Redis is not connected', async () => {
    redisService.isConnected.mockReturnValue(false);

    const values = await observed(QueueNameEnum.SEARCH);

    expect(values).toHaveLength(6);
    expect(values.every(([, value]) => Number.isNaN(value))).toBe(true);
    expect(queues.get(QueueNameEnum.SEARCH)?.getJobCounts).not.toHaveBeenCalled();
  });

  it('leaves a gap only for the queue that fails', async () => {
    queues.get(QueueNameEnum.NOTIFY)?.getJobCounts.mockRejectedValue(new Error('Connection is closed'));

    expect((await observed(QueueNameEnum.NOTIFY)).every(([, value]) => Number.isNaN(value))).toBe(true);
    expect((await observed(QueueNameEnum.SEARCH)).some(([, value]) => Number.isNaN(value))).toBe(false);
  });
});
