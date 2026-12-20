import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SystemChartPeriodEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { PrometheusClient } from '../clients/prometheus.client.js';
import type { PrometheusSeriesType } from '../schemas/prometheus-answer.schema.js';
import { SystemChartsService } from './system-charts.service.js';

const NOW = new Date('2026-12-20T10:00:00Z');
const AT = NOW.getTime() / 1000;

/**
 * A series with one value now
 *
 * @param {Record<string, string>} labels
 * @param {number | null} value
 *
 * @returns {PrometheusSeriesType}
 */
function series(labels: Record<string, string>, value: number | null): PrometheusSeriesType {
  return { labels, samples: [{ at: AT, value }] };
}

describe('SystemChartsService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SystemChartsService;
  let prometheus: DeepMocked<PrometheusClient>;

  /**
   * Build the service over a Prometheus that is set up or not
   *
   * @param {boolean} isConfigured
   *
   * @returns {Promise<void>}
   */
  async function compile(isConfigured: boolean): Promise<void> {
    prometheus = createMock<PrometheusClient>({ isConfigured });
    prometheus.query.mockResolvedValue([]);
    prometheus.queryRange.mockResolvedValue([]);
    moduleFixture = await Test.createTestingModule({
      providers: [
        SystemChartsService,
        { provide: PrometheusClient, useValue: prometheus },
        {
          provide: ConfigService,
          useValue: createConfigMock({
            OTEL_RESOURCE_ATTRIBUTES: 'service.namespace=job-agent,deployment.environment.name=production'
          })
        }
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(SystemChartsService);
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await compile(true);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('puts the series of this environment on one line of moments, nothing where nothing was measured', async () => {
    prometheus.queryRange.mockImplementation(async query => {
      if (query.includes('process_memory_usage')) {
        return Promise.resolve([series({ service_name: 'api' }, 500), series({ service_name: 'web' }, null)]);
      }

      return Promise.resolve(query.includes('job_agent_queue_jobs') ? [series({ queue: 'search' }, 3)] : [series({}, 0.5)]);
    });

    const { state, points } = await subjectUnderTest.find(SystemChartPeriodEnum.HOUR);

    expect(state).toBe('up');
    expect(points).toHaveLength(121);
    expect(points.at(-1)).toEqual({
      at: NOW.toISOString(),
      mac_cpu: 0.5,
      mac_memory: 0.5,
      docker_memory: 0.5,
      api_memory: 500,
      web_memory: null,
      queues: { search: 3, email: null, extract: null, notify: null }
    });
    expect(points[0]).toMatchObject({ mac_cpu: null, api_memory: null });
    expect(prometheus.queryRange.mock.calls[0]?.[0]).toContain('service_namespace="job-agent",deployment_environment_name="production"');
  });

  it('asks for the Mac by the process that measures it, as the collector sends the same names for Docker', async () => {
    await subjectUnderTest.find(SystemChartPeriodEnum.HOUR);

    const queries = prometheus.queryRange.mock.calls.map(([query]) => query);
    const selectors = queries.flatMap(query => query.match(/system_(?:cpu_utilization|memory_usage_bytes)\{[^}]*\}/g) ?? []);

    expect(selectors).toHaveLength(3);
    expect(selectors.every(selector => selector.includes('service_name="api"'))).toBe(true);
  });

  it('gives the memory and the disk of the Docker machine against its limits', async () => {
    prometheus.query.mockResolvedValue([
      series({ __name__: 'system_memory_limit_bytes' }, 17),
      series({ __name__: 'system_linux_memory_available_bytes' }, 13),
      series({ __name__: 'system_filesystem_usage_bytes', state: 'used' }, 100),
      series({ __name__: 'system_filesystem_usage_bytes', state: 'free' }, 140),
      series({ __name__: 'system_filesystem_usage_bytes', state: 'reserved' }, 16)
    ]);

    await expect(subjectUnderTest.findDocker()).resolves.toEqual({
      state: 'up',
      docker: { memory: { used_bytes: 4, total_bytes: 17 }, disk: { used_bytes: 100, total_bytes: 240 } }
    });
  });

  it('knows nothing of the Docker machine when the collector sends nothing', async () => {
    await expect(subjectUnderTest.findDocker()).resolves.toEqual({ state: 'up', docker: null });
  });

  it('says that Prometheus is down, with nothing to draw', async () => {
    prometheus.query.mockRejectedValue(new Error('PROMETHEUS_UNAVAILABLE: no answer'));
    prometheus.queryRange.mockRejectedValue(new Error('PROMETHEUS_UNAVAILABLE: no answer'));

    await expect(subjectUnderTest.findDocker()).resolves.toEqual({ state: 'down', docker: null });
    await expect(subjectUnderTest.find(SystemChartPeriodEnum.DAY)).resolves.toEqual({ state: 'down', points: [] });
  });

  it('says that the metrics are switched off and asks nothing', async () => {
    await moduleFixture.close();
    await compile(false);

    await expect(subjectUnderTest.findDocker()).resolves.toEqual({ state: 'off', docker: null });
    await expect(subjectUnderTest.find(SystemChartPeriodEnum.DAY)).resolves.toEqual({ state: 'off', points: [] });
    expect(prometheus.queryRange).not.toHaveBeenCalled();
  });
});
