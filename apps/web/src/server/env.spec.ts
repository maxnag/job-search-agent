import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Import `env.ts` anew with the given variables — it reads `process.env` once, at import
 *
 * @param {Record<string, string | undefined>} variables
 *
 * @returns {Promise<typeof import('./env').webEnv>}
 */
async function loadEnv(variables: Record<string, string | undefined>): Promise<(typeof import('./env'))['webEnv']> {
  vi.resetModules();

  for (const [key, value] of Object.entries(variables)) {
    vi.stubEnv(key, value);
  }

  return (await import('./env')).webEnv;
}

describe('webEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fills the defaults when nothing is set', async () => {
    const env = await loadEnv({
      NODE_ENV: undefined,
      WEB_ALLOWED_HOSTS: undefined,
      WEB_API_URL: undefined,
      WEB_API_TIMEOUT_MS: undefined,
      WEB_API_SLOW_TIMEOUT_MS: undefined,
      LOG_LEVEL: undefined,
      GRAFANA_PORT: undefined,
      OTEL_EXPORTER_OTLP_ENDPOINT: undefined,
      OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: undefined,
      METRICS_EXPORT_INTERVAL_MS: undefined
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      WEB_ALLOWED_HOSTS: [],
      WEB_API_URL: 'http://127.0.0.1:3000',
      WEB_API_TIMEOUT_MS: 5000,
      WEB_API_SLOW_TIMEOUT_MS: 180000,
      LOG_LEVEL: 'info',
      GRAFANA_PORT: 3003,
      METRICS_EXPORT_INTERVAL_MS: 15000
    });
  });

  it('reads the address and a number from strings', async () => {
    const env = await loadEnv({
      NODE_ENV: 'development',
      WEB_ALLOWED_HOSTS: 'mac.tailnet.example',
      WEB_API_URL: 'http://127.0.0.1:3500',
      WEB_API_TIMEOUT_MS: '2500',
      WEB_API_SLOW_TIMEOUT_MS: '60000',
      LOG_LEVEL: 'debug',
      GRAFANA_PORT: '3503',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp',
      OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: 'http://localhost:9091/api/v1/otlp/v1/metrics',
      METRICS_EXPORT_INTERVAL_MS: '5000'
    });

    expect(env).toEqual({
      NODE_ENV: 'development',
      WEB_ALLOWED_HOSTS: ['mac.tailnet.example'],
      WEB_API_URL: 'http://127.0.0.1:3500',
      WEB_API_TIMEOUT_MS: 2500,
      WEB_API_SLOW_TIMEOUT_MS: 60000,
      LOG_LEVEL: 'debug',
      GRAFANA_PORT: 3503,
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp',
      OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: 'http://localhost:9091/api/v1/otlp/v1/metrics',
      METRICS_EXPORT_INTERVAL_MS: 5000
    });
  });

  it('reads the allowed hosts in lower case, without spaces and empty names', async () => {
    const env = await loadEnv({ WEB_ALLOWED_HOSTS: ' Mac.Tailnet.example, ,192.0.2.1,' });

    expect(env.WEB_ALLOWED_HOSTS).toEqual(['mac.tailnet.example', '192.0.2.1']);
  });

  it('takes empty allowed hosts as none', async () => {
    const env = await loadEnv({ WEB_ALLOWED_HOSTS: '' });

    expect(env.WEB_ALLOWED_HOSTS).toEqual([]);
  });

  it('takes an empty OTLP endpoint as not set — the lines stay on the terminal', async () => {
    const env = await loadEnv({ OTEL_EXPORTER_OTLP_ENDPOINT: '' });

    expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
  });

  it('takes an empty address of the metrics as not set — nothing is collected', async () => {
    const env = await loadEnv({ OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: '' });

    expect(env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT).toBeUndefined();
  });

  it.each([
    ['an address of the metrics that is not a URL', { OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: 'prometheus' }],
    ['a metrics interval of zero', { METRICS_EXPORT_INTERVAL_MS: '0' }],
    ['an allowed host with a scheme', { WEB_ALLOWED_HOSTS: 'https://mac.tailnet.example' }],
    ['an allowed host with a port', { WEB_ALLOWED_HOSTS: 'mac.tailnet.example:443' }],
    ['an allowed host with a path', { WEB_ALLOWED_HOSTS: 'mac.tailnet.example/' }],
    ['allowed hosts divided by a space', { WEB_ALLOWED_HOSTS: 'mac.tailnet.example phone.tailnet.example' }],
    ['an address that is not a URL', { WEB_API_URL: 'the api' }],
    ['a timeout of zero', { WEB_API_TIMEOUT_MS: '0' }],
    ['a fractional timeout', { WEB_API_TIMEOUT_MS: '1.5' }],
    ['an unknown log level', { LOG_LEVEL: 'loud' }],
    ['an OTLP endpoint that is not a URL', { OTEL_EXPORTER_OTLP_ENDPOINT: 'loki' }],
    ['a slow timeout of zero', { WEB_API_SLOW_TIMEOUT_MS: '0' }]
  ])('refuses %s', async (_case, variables) => {
    await expect(loadEnv(variables)).rejects.toThrow();
  });
});
