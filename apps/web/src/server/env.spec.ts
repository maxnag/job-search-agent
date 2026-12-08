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
      WEB_API_URL: undefined,
      WEB_API_TIMEOUT_MS: undefined,
      WEB_API_SLOW_TIMEOUT_MS: undefined,
      LOG_LEVEL: undefined,
      OTEL_EXPORTER_OTLP_ENDPOINT: undefined
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      WEB_API_URL: 'http://127.0.0.1:3000',
      WEB_API_TIMEOUT_MS: 5000,
      WEB_API_SLOW_TIMEOUT_MS: 180000,
      LOG_LEVEL: 'info'
    });
  });

  it('reads the address and a number from strings', async () => {
    const env = await loadEnv({
      NODE_ENV: 'development',
      WEB_API_URL: 'http://127.0.0.1:3500',
      WEB_API_TIMEOUT_MS: '2500',
      WEB_API_SLOW_TIMEOUT_MS: '60000',
      LOG_LEVEL: 'debug',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp'
    });

    expect(env).toEqual({
      NODE_ENV: 'development',
      WEB_API_URL: 'http://127.0.0.1:3500',
      WEB_API_TIMEOUT_MS: 2500,
      WEB_API_SLOW_TIMEOUT_MS: 60000,
      LOG_LEVEL: 'debug',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp'
    });
  });

  it('takes an empty OTLP endpoint as not set — the lines stay on the terminal', async () => {
    const env = await loadEnv({ OTEL_EXPORTER_OTLP_ENDPOINT: '' });

    expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
  });

  it.each([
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
