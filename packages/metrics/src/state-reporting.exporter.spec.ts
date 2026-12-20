import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import type { ResourceMetrics } from '@opentelemetry/sdk-metrics';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StateReportingExporter } from './state-reporting.exporter.js';

const METRICS = {} as ResourceMetrics;

/**
 * An error Node gives for a refused connection: a code and no text
 *
 * @returns {Error}
 */
function refusedConnection(): Error {
  return Object.assign(new AggregateError([]), { code: 'ECONNREFUSED' });
}

describe('StateReportingExporter', () => {
  const onSendingLost = vi.fn();
  const onSendingRestored = vi.fn();
  const resultCallback = vi.fn();
  let exporter: StateReportingExporter;

  /**
   * Send once with the given outcome
   *
   * @param {Error} [error]
   *
   * @returns {void}
   */
  function send(error?: Error): void {
    vi.spyOn(OTLPMetricExporter.prototype, 'export').mockImplementationOnce((_metrics, callback) => {
      callback({ code: error === undefined ? 0 : 1, error });
    });
    exporter.export(METRICS, resultCallback);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    exporter = new StateReportingExporter(
      {
        endpoint: 'http://localhost:9091/api/v1/otlp/v1/metrics',
        intervalMs: 15_000,
        serviceName: 'api',
        version: '1.0.0',
        collectHost: false,
        onSendingLost,
        onSendingRestored
      },
      10_000
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await exporter.shutdown();
  });

  it('keeps quiet while the sending works', () => {
    send();
    send();

    expect(onSendingLost).not.toHaveBeenCalled();
    expect(onSendingRestored).not.toHaveBeenCalled();
  });

  it('tells about a failure once, then about the recovery once', () => {
    send(new Error('Bad Request'));
    send(new Error('Bad Request'));
    send();
    send();

    expect(onSendingLost).toHaveBeenCalledExactlyOnceWith(new Error('Bad Request'));
    expect(onSendingRestored).toHaveBeenCalledOnce();
  });

  it('names an error without a text by its code, or by its name without one', () => {
    send(refusedConnection());
    send();
    send(new AggregateError([]));

    expect(onSendingLost.mock.calls.map(([error]) => (error as Error).message)).toEqual(['ECONNREFUSED', 'AggregateError']);
  });

  it('passes the outcome on to the SDK', () => {
    const error = refusedConnection();

    send(error);

    expect(resultCallback).toHaveBeenCalledWith({ code: 1, error });
  });
});
