import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { testLogger } from '../../../test/server-logger.mock';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { healthAPI } from './health.a-p-i';

vi.mock('next/server', () => ({ connection: vi.fn(async () => Promise.resolve()) }));

/**
 * An answer of `fetch` with a JSON body
 *
 * @param {number} status
 * @param {unknown} body
 *
 * @returns {Response}
 */
function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Body of `/health` of a running API
 *
 * @type {Readonly<{ status: string, version: string, uptime_seconds: number, checks: object }>}
 */
const HEALTHY = { status: 'ok', version: '1.0.0', uptime_seconds: 125, checks: { postgres: 'up', redis: 'up' } } as const;

describe('healthAPI.status', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it('asks /health of the configured API', async () => {
    fetchMock.mockResolvedValue(answer(200, HEALTHY));

    await healthAPI.status();

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/health'));
  });

  it('is OK with the version and the uptime when the API answers ok, whatever the LLM', async () => {
    fetchMock.mockResolvedValue(answer(200, { ...HEALTHY, checks: { ...HEALTHY.checks, llm: 'down' } }));

    await expect(healthAPI.status()).resolves.toEqual({
      status: 'OK',
      version: '1.0.0',
      uptimeSeconds: 125,
      outOfFunds: [],
      downParts: []
    });
    expect(testLogger.warn).not.toHaveBeenCalled();
  });

  it('is DEGRADED and names the service that is down when the API answers 503', async () => {
    fetchMock.mockResolvedValue(answer(503, { ...HEALTHY, status: 'error', checks: { postgres: 'up', redis: 'down' } }));

    await expect(healthAPI.status()).resolves.toEqual({
      status: 'DEGRADED',
      version: '1.0.0',
      uptimeSeconds: 125,
      outOfFunds: [],
      downParts: ['redis']
    });
  });

  it.each([
    ['not reachable', new TypeError('fetch failed'), APIErrorCodeEnum.API_UNAVAILABLE],
    ['too slow', new DOMException('The operation timed out', 'TimeoutError'), APIErrorCodeEnum.API_TIMEOUT]
  ])('is DOWN when the API is %s, and warns with the code only', async (_case, error, code) => {
    fetchMock.mockRejectedValue(error);

    await expect(healthAPI.status()).resolves.toEqual({ status: 'DOWN', outOfFunds: [], downParts: [] });
    expect(testLogger.warn).toHaveBeenCalledWith({ message: 'API health check failed', code });
  });

  it('is DOWN when the API answers another error status', async () => {
    fetchMock.mockResolvedValue(answer(500, { status: 'error' }));

    await expect(healthAPI.status()).resolves.toEqual({ status: 'DOWN', outOfFunds: [], downParts: [] });
    expect(testLogger.warn).toHaveBeenCalledWith({ message: 'API health check failed', code: APIErrorCodeEnum.API_ERROR });
  });

  it.each([
    ['an unknown status', { ...HEALTHY, status: 'maybe' }],
    ['no status', {}],
    ['no uptime', { status: 'ok', version: '1.0.0' }]
  ])('is DOWN when the answer has %s', async (_case, body) => {
    fetchMock.mockResolvedValue(answer(200, body));

    await expect(healthAPI.status()).resolves.toEqual({ status: 'DOWN', outOfFunds: [], downParts: [] });
    expect(testLogger.warn).toHaveBeenCalledWith({
      message: 'API health check failed',
      code: APIErrorCodeEnum.API_INVALID_ANSWER
    });
  });

  it('is DOWN when the body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html></html>', { status: 200 }));

    await expect(healthAPI.status()).resolves.toEqual({ status: 'DOWN', outOfFunds: [], downParts: [] });
  });

  it('does not swallow an error that is not about the API', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => {
        throw new RangeError('broken runtime');
      }
    } as unknown as Response);

    await expect(healthAPI.status()).rejects.toThrow(RangeError);
  });
});
