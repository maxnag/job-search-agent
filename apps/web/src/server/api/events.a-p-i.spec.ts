import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { eventsAPI } from './events.a-p-i';

/**
 * A `fetch` that never answers and fails with the reason of its signal once the signal ends it
 *
 * @param {string} _url
 * @param {RequestInit} [init]
 *
 * @returns {Promise<Response>}
 */
const hangingFetch = (_url: unknown, init?: RequestInit): Promise<Response> =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error), { once: true });
  });

describe('eventsAPI.stream', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('gives the body of the stream of /api/events', async () => {
    const body = new Response('event: heartbeat\n\n').body;

    fetchMock.mockResolvedValue(new Response(body));

    await expect(eventsAPI.stream(new AbortController().signal)).resolves.toBe(body);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/events'));
  });

  it('keeps the stream open past the time limit and ends it with the browser', async () => {
    vi.useFakeTimers();

    const browser = new AbortController();

    fetchMock.mockResolvedValue(new Response('event: heartbeat\n\n'));
    await eventsAPI.stream(browser.signal);

    const signal = fetchMock.mock.calls[0]?.[1]?.signal;

    vi.advanceTimersByTime(60_000);
    expect(signal?.aborted).toBe(false);

    browser.abort();
    expect(signal?.aborted).toBe(true);
  });

  it('answers API_TIMEOUT when the API gives no answer within 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(hangingFetch);

    const failure = eventsAPI.stream(new AbortController().signal).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(4999);
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(await failure).toMatchObject({ code: 'API_TIMEOUT' });
  });

  it('answers API_UNAVAILABLE when the API is not reachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(eventsAPI.stream(new AbortController().signal)).rejects.toMatchObject({ code: 'API_UNAVAILABLE' });
  });

  it('answers API_ERROR for a refusal and drops its body', async () => {
    const answer = new Response('{"code":"NOT_FOUND"}', { status: 404 });
    const cancel = vi.spyOn(answer.body as ReadableStream<Uint8Array>, 'cancel');

    fetchMock.mockResolvedValue(answer);

    await expect(eventsAPI.stream(new AbortController().signal)).rejects.toMatchObject({ code: 'API_ERROR' });
    expect(cancel).toHaveBeenCalled();
  });

  it('answers API_ERROR for an answer without a body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    await expect(eventsAPI.stream(new AbortController().signal)).rejects.toMatchObject({ code: 'API_ERROR' });
  });
});
