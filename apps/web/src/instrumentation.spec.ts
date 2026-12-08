import { describe, expect, it } from 'vitest';

import { requestLogger, testLogger } from '../test/server-logger.mock';
import { onRequestError, register } from './instrumentation';

/**
 * What Next says about the place an error came from
 */
type ContextType = Parameters<typeof onRequestError>[2];

const CONTEXT = {
  routerKind: 'App Router',
  routePath: '/[locale]/vacancies',
  routeType: 'render',
  renderSource: 'react-server-components'
} as ContextType;

describe('instrumentation', () => {
  it('sets nothing up at start', () => {
    expect(register()).toBeUndefined();
  });

  it('logs an error Next caught once, under the request id of its request', async () => {
    const error = Object.assign(new Error('The API is not reachable'), { digest: '1852918458' });

    await onRequestError(error, { path: '/en/vacancies', method: 'GET', headers: { 'x-request-id': 'chain-of-the-page' } }, CONTEXT);

    expect(requestLogger).toHaveBeenCalledWith('NextRequest', 'chain-of-the-page');
    expect(testLogger.error).toHaveBeenCalledWith({
      err: error,
      method: 'GET',
      path: '/en/vacancies',
      route: '/[locale]/vacancies',
      route_type: 'render'
    });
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
