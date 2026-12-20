import { setTimeout } from 'node:timers/promises';

import { metrics } from '@opentelemetry/api';
import { HostMetricsInstrumentation } from '@opentelemetry/instrumentation-host-metrics';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { detectResources, resourceAttributesEnvDetector, resourceFromAttributes } from '@opentelemetry/resources';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';

import type { IMetricsHandle } from './interfaces/metrics-handle.interface.js';
import type { IMetricsSettings } from './interfaces/metrics-settings.interface.js';
import { StateReportingExporter } from './state-reporting.exporter.js';

/**
 * Name of the meter of the project's own instruments
 *
 * @type {string}
 */
const METER_NAME = 'job-agent';

/**
 * Longest one sending may take — 10 seconds; a shorter interval between sendings shortens it
 *
 * @type {number}
 */
const SEND_TIMEOUT_MS = 10_000;

/**
 * How long a stopping process waits for its last values to leave — 3 seconds
 *
 * @type {number}
 */
const STOP_TIMEOUT_MS = 3000;

/**
 * Groups of the host instrumentation about the process itself
 *
 * @type {readonly string[]}
 */
const PROCESS_GROUPS: readonly string[] = ['process.cpu', 'process.memory'];

/**
 * Groups about the machine. Its memory is not here: the instrumentation takes `os.freemem()`, which on macOS counts the
 * file cache as used and shows a full memory at all times
 *
 * @type {readonly string[]}
 */
const HOST_GROUPS: readonly string[] = ['system.cpu', 'system.network'];

/**
 * Stop a provider within the time limit: with the receiver down it would retry until its own timeout
 *
 * @param {MeterProvider} provider
 *
 * @returns {Promise<void>}
 */
async function stopProvider(provider: MeterProvider): Promise<void> {
  const stopped = provider.shutdown().catch(() => undefined);

  await Promise.race([stopped, setTimeout(STOP_TIMEOUT_MS, undefined, { ref: false })]);
}

/**
 * Start the metrics of a process: the runtime of Node, its CPU and memory, the machine when asked, and the instruments
 * the process creates itself. Without an address it starts nothing — the exporter would otherwise take
 * `OTEL_EXPORTER_OTLP_ENDPOINT`, the address of the logs
 *
 * @param {IMetricsSettings} settings
 *
 * @returns {IMetricsHandle}
 */
export function startMetrics(settings: IMetricsSettings): IMetricsHandle {
  if (settings.endpoint === undefined) {
    return { meter: metrics.getMeter(METER_NAME), stop: async () => Promise.resolve() };
  }

  const timeoutMs = Math.min(SEND_TIMEOUT_MS, settings.intervalMs);
  const provider = new MeterProvider({
    resource: detectResources({ detectors: [resourceAttributesEnvDetector] }).merge(
      resourceFromAttributes({ 'service.name': settings.serviceName, 'service.version': settings.version })
    ),
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new StateReportingExporter(settings, timeoutMs),
        exportIntervalMillis: settings.intervalMs,
        exportTimeoutMillis: timeoutMs
      })
    ]
  });

  /** The host instrumentation takes its meter from the global provider when it is created */
  metrics.setGlobalMeterProvider(provider);

  const runtime = new RuntimeNodeInstrumentation();
  const host = new HostMetricsInstrumentation({ metricGroups: [...PROCESS_GROUPS, ...(settings.collectHost ? HOST_GROUPS : [])] });

  /** The runtime one creates its instruments only when it is given a provider */
  runtime.setMeterProvider(provider);

  return {
    meter: provider.getMeter(METER_NAME),
    stop: async () => {
      await stopProvider(provider);
      runtime.disable();
      host.disable();
    }
  };
}
