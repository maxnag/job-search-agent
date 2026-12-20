import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Meter } from '@opentelemetry/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startMetrics } from '@job-agent/metrics';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { MetricsService } from './metrics.service.js';

vi.mock('@job-agent/metrics', () => ({ startMetrics: vi.fn() }));

const ENDPOINT = 'http://localhost:9091/api/v1/otlp/v1/metrics';

describe('MetricsService (unit)', () => {
  const meter = {} as Meter;
  const stop = vi.fn(async () => Promise.resolve());
  let moduleFixture: TestingModule;
  let subjectUnderTest: MetricsService;

  beforeEach(async () => {
    vi.mocked(startMetrics).mockReset().mockReturnValue({ meter, stop });
    moduleFixture = await Test.createTestingModule({
      providers: [
        MetricsService,
        {
          provide: ConfigService,
          useValue: createConfigMock({
            OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: ENDPOINT,
            METRICS_EXPORT_INTERVAL_MS: 15_000,
            APP_VERSION: '1.2.3'
          })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(MetricsService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('starts the metrics of the process `api`, the machine included, and gives their meter', () => {
    expect(startMetrics).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: ENDPOINT, intervalMs: 15_000, serviceName: 'api', version: '1.2.3', collectHost: true })
    );
    expect(subjectUnderTest.meter).toBe(meter);
  });

  it('logs a lost sending as a warning and a restored one as an event', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const settings = vi.mocked(startMetrics).mock.lastCall![0];

    settings.onSendingLost(new Error('ECONNREFUSED'));
    settings.onSendingRestored();

    expect(warn).toHaveBeenCalledWith({ message: 'Metrics not sent, no more lines until they are', reason: 'ECONNREFUSED' });
    expect(log).toHaveBeenCalledWith({ message: 'Metrics sent again' });
  });

  it('sends the last values when the process stops', async () => {
    stop.mockClear();

    await subjectUnderTest.onApplicationShutdown();

    expect(stop).toHaveBeenCalledOnce();
  });
});
