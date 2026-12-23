import { createRequire } from 'node:module';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.unmock('@/server/logger');

/**
 * Finds the transports from the web app, as the logger does
 *
 * @type {NodeJS.Require}
 */
const webRequire: NodeJS.Require = createRequire(import.meta.url);

/**
 * What the module gave pino and what its loggers were made of
 */
interface IPinoCall {
  /**
   * Options of the root logger
   *
   * @var {Record<string, unknown>}
   */
  readonly options: {
    readonly level: string;
    readonly transport: { readonly targets: readonly { readonly target: string; readonly options: Record<string, unknown> }[] };
    readonly formatters: { readonly log: (line: Record<string, unknown>) => Record<string, unknown> };
  };

  /**
   * Bindings of the children made from the root
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly child: ReturnType<typeof vi.fn>;
}

/**
 * Load the logger module under the given environment, with pino replaced
 *
 * @param {Record<string, string | undefined>} env
 *
 * @returns {Promise<IPinoCall & { loggerModule: typeof import('./logger') }>}
 */
async function loadLogger(env: Record<string, string | undefined>): Promise<IPinoCall & { loggerModule: typeof import('./logger') }> {
  Object.entries(env).forEach(([key, value]) => vi.stubEnv(key, value));

  const child = vi.fn((bindings: Record<string, unknown>) => ({ bindings }));
  const pino = Object.assign(
    vi.fn(() => ({ child })),
    { stdSerializers: (await vi.importActual<typeof import('pino')>('pino')).stdSerializers }
  );

  vi.doMock('pino', () => ({ default: pino }));

  const loggerModule = await import('./logger');
  const [[options]] = pino.mock.calls as unknown as [[IPinoCall['options']]];

  return { loggerModule, options, child };
}

describe('server logger', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock('pino');
    vi.resetModules();
  });

  it('gives each line its context and the request id of the request it serves', async () => {
    const { loggerModule, child } = await loadLogger({ NODE_ENV: 'production' });

    await loggerModule.serverLogger('APIClient');

    expect(child).toHaveBeenCalledWith({ context: 'APIClient', request_id: '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d' });
  });

  it('gives a line Next reports the request id it is given', async () => {
    const { loggerModule, child } = await loadLogger({ NODE_ENV: 'production' });

    loggerModule.requestLogger('NextRequest', 'chain-of-the-request');

    expect(child).toHaveBeenCalledWith({ context: 'NextRequest', request_id: 'chain-of-the-request' });
  });

  it('writes JSON to stdout outside development and readable lines in it', async () => {
    const production = await loadLogger({ NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: '' });

    expect(production.options.transport.targets.map(target => target.target)).toEqual([webRequire.resolve('pino/file')]);

    vi.resetModules();

    const development = await loadLogger({ NODE_ENV: 'development', OTEL_EXPORTER_OTLP_ENDPOINT: '' });

    expect(development.options.transport.targets.map(target => target.target)).toEqual([webRequire.resolve('pino-pretty')]);
  });

  it('ships to Loki as web when an OTLP endpoint is set, leaving the project and the environment to the environment', async () => {
    const { options } = await loadLogger({ NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp' });
    const loki = options.transport.targets.find(target => target.target === webRequire.resolve('pino-opentelemetry-transport'));

    expect(loki?.options.resourceAttributes).toMatchObject({ 'service.name': 'web' });
    expect(loki?.options.resourceAttributes).not.toHaveProperty('service.namespace');
    expect(loki?.options.resourceAttributes).not.toHaveProperty('deployment.environment.name');
  });

  it('types an error by its name and says its text once', async () => {
    const { options } = await loadLogger({ NODE_ENV: 'production' });
    const error = new Error('The API is not reachable');

    error.name = 'APIClientError';

    const line = options.formatters.log({ err: error });

    expect(line.exception_type).toBe('APIClientError');
    expect(line).not.toHaveProperty('err');
    expect(line).not.toHaveProperty('message');
    expect(line.exception_stacktrace).toMatch(/^\s+at /);
  });
});
