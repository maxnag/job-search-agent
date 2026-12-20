import { metrics } from '@opentelemetry/api';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import type { ResourceMetrics } from '@opentelemetry/sdk-metrics';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IMetricsHandle } from './interfaces/metrics-handle.interface.js';
import type { IMetricsSettings } from './interfaces/metrics-settings.interface.js';
import { startMetrics } from './start-metrics.js';

const SETTINGS: IMetricsSettings = {
  endpoint: 'http://localhost:9091/api/v1/otlp/v1/metrics',
  intervalMs: 60_000,
  serviceName: 'api',
  version: '1.2.3',
  collectHost: false,
  onSendingLost: () => undefined,
  onSendingRestored: () => undefined
};

describe('startMetrics', () => {
  let send: MockInstance<OTLPMetricExporter['export']>;
  let handle: IMetricsHandle | undefined;

  /**
   * Start, stop and return what the stop sent
   *
   * @param {Partial<IMetricsSettings>} [settings]
   *
   * @returns {Promise<ResourceMetrics>}
   */
  async function sentAtStop(settings: Partial<IMetricsSettings> = {}): Promise<ResourceMetrics> {
    handle = startMetrics({ ...SETTINGS, ...settings });
    handle.meter.createCounter('probe').add(1);
    await handle.stop();

    return send.mock.lastCall![0];
  }

  /**
   * Names of the metrics sent
   *
   * @param {ResourceMetrics} sent
   *
   * @returns {string[]}
   */
  function namesOf(sent: ResourceMetrics): string[] {
    return sent.scopeMetrics.flatMap(scope => scope.metrics.map(metric => metric.descriptor.name));
  }

  beforeEach(() => {
    vi.stubEnv('OTEL_RESOURCE_ATTRIBUTES', 'service.namespace=job-agent,deployment.environment.name=local');
    send = vi.spyOn(OTLPMetricExporter.prototype, 'export').mockImplementation((_metrics, callback) => {
      callback({ code: 0 });
    });
  });

  afterEach(async () => {
    await handle?.stop();
    handle = undefined;
    metrics.disable();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('starts nothing without an address — the one of the logs is not taken instead', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:3100/otlp');
    const setProvider = vi.spyOn(metrics, 'setGlobalMeterProvider');

    handle = startMetrics({ ...SETTINGS, endpoint: undefined });
    handle.meter.createCounter('probe').add(1);
    await handle.stop();

    expect(setProvider).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends the last values at the stop, under the process, the project and the environment', async () => {
    const sent = await sentAtStop();

    expect(namesOf(sent)).toContain('probe');
    expect(sent.resource.attributes).toMatchObject({
      'service.name': 'api',
      'service.version': '1.2.3',
      'service.namespace': 'job-agent',
      'deployment.environment.name': 'local'
    });
  });

  it('measures the process and the runtime, the machine only when asked', async () => {
    const own = namesOf(await sentAtStop());

    expect(own).toEqual(expect.arrayContaining(['process.cpu.time', 'process.memory.usage', 'v8js.memory.heap.used']));
    expect(own.filter(name => name.startsWith('system.'))).toEqual([]);

    metrics.disable();

    const withHost = namesOf(await sentAtStop({ collectHost: true }));

    expect(withHost).toContain('system.cpu.time');
    expect(withHost).not.toContain('system.memory.usage');
  });

  it('stops even when the last sending fails', async () => {
    send.mockImplementation((_metrics, callback) => {
      callback({ code: 1, error: new Error('ECONNREFUSED') });
    });
    handle = startMetrics(SETTINGS);

    await expect(handle.stop()).resolves.toBeUndefined();
  });
});
