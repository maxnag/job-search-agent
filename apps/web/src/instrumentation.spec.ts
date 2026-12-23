import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { requestLogger, testLogger } from '../test/server-logger.mock';
import { onRequestError, register } from './instrumentation';

const { startWebMetrics } = vi.hoisted(() => ({ startWebMetrics: vi.fn(async () => Promise.resolve()) }));

vi.mock('./server/metrics', () => ({ startWebMetrics }));

/**
 * What Next says about the place an error came from
 */
type ContextType = Parameters<typeof onRequestError>[2];

const REQUEST_ID = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

const CONTEXT = {
  routerKind: 'App Router',
  routePath: '/[locale]/vacancies',
  routeType: 'render',
  renderSource: 'react-server-components'
} as ContextType;

describe('instrumentation', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    startWebMetrics.mockClear();
  });

  it('starts the metrics in the Node runtime of the server', async () => {
    await register();

    expect(startWebMetrics).toHaveBeenCalledOnce();
  });

  it('sets nothing up in the edge runtime', () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');

    expect(register()).toBeUndefined();
    expect(startWebMetrics).not.toHaveBeenCalled();
  });

  it('logs nothing in the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');

    await onRequestError(new Error('boom'), { path: '/en/vacancies', method: 'GET', headers: {} }, CONTEXT);

    expect(requestLogger).not.toHaveBeenCalled();
  });

  it('logs an error Next caught once, under the request id of its request, with the route template, never the path', async () => {
    const error = Object.assign(new Error('The API is not reachable'), { digest: '1852918458' });

    await onRequestError(error, { path: '/en/vacancies', method: 'GET', headers: { 'x-request-id': REQUEST_ID } }, CONTEXT);

    expect(requestLogger).toHaveBeenCalledWith('NextRequest', REQUEST_ID);
    expect(testLogger.error).toHaveBeenCalledWith({
      message: 'The API is not reachable',
      err: error,
      http_request_method: 'GET',
      http_route: '/[locale]/vacancies',
      next_route_type: 'render'
    });
  });

  it('starts a chain of its own for a request id that is not a UUID', async () => {
    await onRequestError(
      new Error('boom'),
      { path: '/en/vacancies', method: 'GET', headers: { 'x-request-id': 'chain-of-the-page' } },
      CONTEXT
    );

    const [[, requestId]] = requestLogger.mock.calls as [[string, string]];

    expect(requestId).toMatch(/^[\da-f-]{36}$/);
  });

  it('starts a chain of its own for a request that has no request id, and logs a thrown value as an error', async () => {
    await onRequestError(
      'boom',
      { path: '/api/events', method: 'GET', headers: {} },
      {
        ...CONTEXT,
        routePath: '/api/events',
        routeType: 'route'
      }
    );

    const [[, requestId]] = requestLogger.mock.calls as [[string, string]];
    const [[line]] = testLogger.error.mock.calls as [[{ err: Error }]];

    expect(requestId).toMatch(/^[\da-f-]{36}$/);
    expect(line.err).toBeInstanceOf(Error);
    expect(line.err.message).toBe('boom');
  });
});
