import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import type { BatchObservableCallback, Meter, ObservableGauge } from '@opentelemetry/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QueueNameEnum } from '@job-agent/shared';

import { MetricsService } from './metrics.service.js';
import { QueueStateService } from './queue-state.service.js';
import { QueueMetrics } from './queue.metrics.js';

const COUNTS = { waiting: 2, prioritized: 0, active: 1, delayed: 3, failed: 4 };

describe('QueueMetrics (unit)', () => {
  const depth = { id: 'depth' } as unknown as ObservableGauge;
  const oldest = { id: 'oldest' } as unknown as ObservableGauge;
  let moduleFixture: TestingModule;
  let subjectUnderTest: QueueMetrics;
  let states: DeepMocked<QueueStateService>;
  let measure: BatchObservableCallback;

  beforeEach(async () => {
    const meter = createMock<Meter>({
      createObservableGauge: (name: string) => (name === 'job_agent.queue.jobs' ? depth : oldest),
      addBatchObservableCallback: (callback: BatchObservableCallback) => {
        measure = callback;
      }
    });

    states = createMock<QueueStateService>();
    moduleFixture = await Test.createTestingModule({
      providers: [QueueMetrics, { provide: MetricsService, useValue: { meter } }, { provide: QueueStateService, useValue: states }]
    }).compile();
    subjectUnderTest = moduleFixture.get(QueueMetrics);
    subjectUnderTest.onModuleInit();
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('observes the jobs of a queue by state and the wait in seconds', async () => {
    const observe = vi.fn();

    states.readAll.mockResolvedValue([{ queue: QueueNameEnum.SEARCH, counts: COUNTS, oldestReadyMs: 90_000 }]);
    await measure({ observe });

    expect(observe.mock.calls).toEqual([
      ...Object.entries(COUNTS).map(([state, count]) => [depth, count, { queue: 'search', state }]),
      [oldest, 90, { queue: 'search' }]
    ]);
  });

  it('leaves a gap for a queue that could not be read', async () => {
    const observe = vi.fn();

    states.readAll.mockResolvedValue([{ queue: QueueNameEnum.SEARCH }]);
    await measure({ observe });

    expect(observe.mock.calls.map(([, value]) => value as number)).toEqual(Array.from({ length: 6 }, () => Number.NaN));
  });
});
