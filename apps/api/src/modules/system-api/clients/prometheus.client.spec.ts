import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { PrometheusClient } from './prometheus.client.js';

const fetchMock = vi.fn();

/**
 * A client of the Prometheus the metrics are sent to
 *
 * @param {string} [endpoint]
 *
 * @returns {PrometheusClient}
 */
function client(endpoint?: string): PrometheusClient {
  return new PrometheusClient(createConfigMock({ OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: endpoint, PROMETHEUS_TIMEOUT_MS: 3000 }));
}

/**
 * An answer of Prometheus with the given series
 *
 * @param {unknown[]} result
 *
 * @returns {{ json: () => Promise<unknown> }}
 */
function answer(result: unknown[]): { readonly json: () => Promise<unknown> } {
  return { json: async () => Promise.resolve({ status: 'success', data: { resultType: 'vector', result } }) };
}

describe('PrometheusClient', () => {
  const ENDPOINT = 'http://localhost:9091/api/v1/otlp/v1/metrics';

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock.mockReset());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the server the metrics are sent to, within the limit of time', async () => {
    fetchMock.mockResolvedValue(answer([{ metric: { state: 'used' }, value: [100, '2.5'] }]));

    await expect(client(ENDPOINT).query('up{a="b"}')).resolves.toEqual([{ labels: { state: 'used' }, samples: [{ at: 100, value: 2.5 }] }]);

    const [url, init] = fetchMock.mock.lastCall as [string, RequestInit];

    expect(url).toBe('http://localhost:9091/api/v1/query?query=up%7Ba%3D%22b%22%7D');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('takes what was not measured for nothing, never for zero', async () => {
    fetchMock.mockResolvedValue(
      answer([
        {
          metric: {},
          values: [
            [100, '1'],
            [130, 'NaN'],
            [160, '+Inf']
          ]
        }
      ])
    );

    const [series] = await client(ENDPOINT).queryRange('up', { start: 100, end: 160, step: 30 });

    expect(series?.samples.map(({ value }) => value)).toEqual([1, null, null]);
    expect(fetchMock.mock.lastCall?.[0]).toContain('/api/v1/query_range?query=up&start=100&end=160&step=30');
  });

  it('names a Prometheus that does not answer and an answer it does not know', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(client(ENDPOINT).query('up')).rejects.toThrow('PROMETHEUS_UNAVAILABLE');

    fetchMock.mockResolvedValueOnce({ json: async () => Promise.resolve({ status: 'error', error: 'parse error' }) });
    await expect(client(ENDPOINT).query('up')).rejects.toThrow('PROMETHEUS_INVALID_ANSWER');
  });

  it('asks nobody when the metrics are switched off', async () => {
    const off = client();

    expect(off.isConfigured).toBe(false);
    await expect(off.query('up')).rejects.toThrow('PROMETHEUS_UNAVAILABLE');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
