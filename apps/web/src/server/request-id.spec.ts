import { headers } from 'next/headers';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.unmock('@/server/request-id');
vi.mock('next/headers', () => ({ headers: vi.fn() }));

const SENT = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

/**
 * The request id of a request with the given header, read by a fresh copy of the module
 *
 * @param {string | null} header
 *
 * @returns {Promise<string>}
 */
async function requestIdWith(header: string | null): Promise<string> {
  vi.mocked(headers).mockResolvedValue(new Headers(header === null ? {} : { 'x-request-id': header }));

  const { currentRequestId } = await import('./request-id');

  return currentRequestId();
}

describe('currentRequestId', () => {
  afterEach(() => {
    vi.resetModules();
  });

  it('takes the request id the proxy gave the request', async () => {
    await expect(requestIdWith(SENT)).resolves.toBe(SENT);
  });

  it.each([
    ['no request id — a route handler the proxy does not see', null],
    ['text that is not a UUID', 'not-a-uuid']
  ])('starts a chain of its own for %s', async (_case, header) => {
    const requestId = await requestIdWith(header);

    expect(requestId).toMatch(UUID);
    expect(requestId).not.toBe(SENT);
  });

  it('starts a chain of its own outside a request, where the headers cannot be read', async () => {
    vi.mocked(headers).mockRejectedValue(new Error('`headers` was called outside a request scope'));

    const { currentRequestId } = await import('./request-id');

    await expect(currentRequestId()).resolves.toMatch(UUID);
  });
});
