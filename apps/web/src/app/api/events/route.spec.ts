import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { eventsAPI } from '@/server/api/events.a-p-i';

import { testLogger } from '../../../../test/server-logger.mock';
import { GET } from './route';

vi.mock('@/server/api/events.a-p-i', () => ({ eventsAPI: { stream: vi.fn() } }));

describe('GET /api/events', () => {
  let browser: AbortController;

  /**
   * Ask the route for the stream
   *
   * @returns {Promise<Response>}
   */
  const get = (): Promise<Response> => GET(new Request('http://127.0.0.1:3001/api/events', { signal: browser.signal }));

  beforeEach(() => {
    browser = new AbortController();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(eventsAPI.stream).mockReset();
  });

  it('passes the stream of the API on, never cached or compressed, until the browser goes', async () => {
    vi.mocked(eventsAPI.stream).mockResolvedValue(new Response('event: heartbeat\n\n').body as ReadableStream<Uint8Array>);

    const response = await get();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
    await expect(response.text()).resolves.toBe('event: heartbeat\n\n');

    const [signal] = vi.mocked(eventsAPI.stream).mock.calls[0] ?? [];

    expect(signal?.aborted).toBe(false);
    browser.abort();
    expect(signal?.aborted).toBe(true);
  });

  it('answers 502 and warns when the API gives no stream', async () => {
    vi.mocked(eventsAPI.stream).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    expect((await get()).status).toBe(502);
    expect(testLogger.warn).toHaveBeenCalledWith({ message: 'Event stream not opened', code: 'API_UNAVAILABLE' });
  });

  it('answers 502 without a warning when the browser went before the answer', async () => {
    browser.abort();
    vi.mocked(eventsAPI.stream).mockRejectedValue(new Error('aborted'));

    expect((await get()).status).toBe(502);
    expect(testLogger.warn).not.toHaveBeenCalled();
  });

  it('passes on a failure that is not of the API', async () => {
    vi.mocked(eventsAPI.stream).mockRejectedValue(new Error('bug'));

    await expect(get()).rejects.toThrow('bug');
  });
});
