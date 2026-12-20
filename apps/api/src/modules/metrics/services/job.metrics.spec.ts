import { EventEmitter } from 'node:events';

import { createMock } from '@golevelup/ts-vitest';
import { WorkerHost } from '@nestjs/bullmq';
import { DiscoveryService } from '@nestjs/core';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Counter, Histogram, Meter } from '@opentelemetry/api';
import type { Worker } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobMetrics } from './job.metrics.js';
import { MetricsService } from './metrics.service.js';

const STARTED_AT = 1_000_000;
const JOB = { queueName: 'search', name: 'scan-source', processedOn: STARTED_AT };

/**
 * A consumer whose worker is a bare emitter
 */
class TestConsumer extends WorkerHost {
  /**
   * The worker of the consumer
   *
   * @var {EventEmitter}
   */
  readonly events = new EventEmitter();

  /**
   * The emitter in place of a connected worker
   *
   * @returns {Worker}
   */
  override get worker(): Worker {
    return this.events as Worker;
  }

  /**
   * @returns {Promise<void>}
   */
  async process(): Promise<void> {
    return Promise.resolve();
  }
}

describe('JobMetrics (unit)', () => {
  const add = vi.fn();
  const record = vi.fn();
  let moduleFixture: TestingModule;
  let subjectUnderTest: JobMetrics;
  let consumer: TestConsumer;

  beforeEach(async () => {
    consumer = new TestConsumer();

    const meter = createMock<Meter>({
      createCounter: () => createMock<Counter>({ add }),
      createHistogram: () => createMock<Histogram>({ record })
    });
    const providers = [{ instance: consumer }, { instance: {} }, { instance: undefined }];

    moduleFixture = await Test.createTestingModule({
      providers: [
        JobMetrics,
        { provide: MetricsService, useValue: { meter } },
        { provide: DiscoveryService, useValue: { getProviders: () => providers } }
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(JobMetrics);
    subjectUnderTest.onApplicationBootstrap();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.clearAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('starts every queue and outcome at zero, so the first failure is seen as growth', () => {
    expect(add).toHaveBeenCalledTimes(12);
    expect(add).toHaveBeenCalledWith(0, { queue: 'notify', outcome: 'failed' });
  });

  it('counts a completed job and its duration in seconds', () => {
    consumer.events.emit('completed', { ...JOB, finishedOn: STARTED_AT + 2500 });

    expect(add).toHaveBeenLastCalledWith(1, { queue: 'search', outcome: 'completed' });
    expect(record).toHaveBeenCalledWith(2.5, { queue: 'search', job_name: 'scan-source', outcome: 'completed' });
  });

  it('counts a failure with attempts left as retried, timed until now', () => {
    vi.useFakeTimers({ now: STARTED_AT + 4000 });

    consumer.events.emit('failed', JOB);

    expect(add).toHaveBeenLastCalledWith(1, { queue: 'search', outcome: 'retried' });
    expect(record).toHaveBeenCalledWith(4, { queue: 'search', job_name: 'scan-source', outcome: 'retried' });
  });

  it('counts a job given up as failed', () => {
    consumer.events.emit('failed', { ...JOB, finishedOn: STARTED_AT + 1000 });

    expect(add).toHaveBeenLastCalledWith(1, { queue: 'search', outcome: 'failed' });
  });

  it('skips a failure without its job and a duration without a start', () => {
    add.mockClear();

    consumer.events.emit('failed', undefined);

    expect(add).not.toHaveBeenCalled();

    consumer.events.emit('completed', { ...JOB, processedOn: undefined });

    expect(add).toHaveBeenCalledOnce();
    expect(record).not.toHaveBeenCalled();
  });
});
