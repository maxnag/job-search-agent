import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { requestJSON, requestOptional, requestRaw } from './request';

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

const schema = z.object({ name: z.string() });

describe('the request core', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('asks the configured API with GET, never from the cache, with a time limit', async () => {
    fetchMock.mockResolvedValue(answer(200, { name: 'Northwind' }));

    await expect(requestJSON('/api/things', schema)).resolves.toEqual({ name: 'Northwind' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/things'));
    expect(init?.method).toBe('GET');
    expect(init?.cache).toBe('no-store');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.body).toBeUndefined();
  });

  it('waits on the given signal instead of the time limit', async () => {
    const signal = new AbortController().signal;

    fetchMock.mockResolvedValue(new Response('data'));

    await requestRaw('/api/events', { signal });

    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(signal);
  });

  it('sends a body as JSON and a form as it is', async () => {
    const form = new FormData();

    form.set('profile', 'developer');
    fetchMock.mockImplementation(() => Promise.resolve(answer(200, { name: 'Northwind' })));

    await requestJSON('/api/things', schema, { method: 'POST', body: { name: 'Northwind' } });
    await requestJSON('/api/things', schema, { method: 'POST', body: form });

    const [, json] = fetchMock.mock.calls[0] ?? [];
    const [, multipart] = fetchMock.mock.calls[1] ?? [];

    expect(json?.method).toBe('POST');
    expect(json?.body).toBe(JSON.stringify({ name: 'Northwind' }));
    expect(new Headers(json?.headers).get('content-type')).toBe('application/json');
    expect(multipart?.body).toBe(form);
    expect(new Headers(multipart?.headers).has('content-type')).toBe(false);
  });

  it.each([
    ['not reachable', new TypeError('fetch failed'), APIErrorCodeEnum.API_UNAVAILABLE],
    ['too slow', new DOMException('The operation timed out', 'TimeoutError'), APIErrorCodeEnum.API_TIMEOUT]
  ])('answers the code when the API is %s', async (_case, error, code) => {
    fetchMock.mockRejectedValue(error);

    await expect(requestRaw('/api/things')).rejects.toMatchObject({ code, cause: error });
    await expect(requestJSON('/api/things', schema)).rejects.toMatchObject({ code });
  });

  it('gives the answer of any status as it is', async () => {
    const response = answer(500, {});

    fetchMock.mockResolvedValue(response);

    await expect(requestRaw('/api/things')).resolves.toBe(response);
  });

  it('answers API_NOT_FOUND for 404 unless 404 is accepted', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answer(404, { name: 'nobody' })));

    await expect(requestJSON('/api/things/7', schema)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_NOT_FOUND });
    await expect(requestJSON('/api/things/7', schema, { acceptedStatuses: [404] })).resolves.toEqual({ name: 'nobody' });
  });

  it('answers API_ERROR with the code of the API, or without one when the body has none', async () => {
    fetchMock.mockResolvedValueOnce(answer(422, { code: 'SOURCE_BOARD_UNREADABLE', message: 'The board was not read' }));
    fetchMock.mockResolvedValueOnce(new Response('<html></html>', { status: 500 }));

    await expect(requestJSON('/api/things', schema)).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR,
      apiCode: 'SOURCE_BOARD_UNREADABLE'
    });
    await expect(requestJSON('/api/things', schema)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR, apiCode: undefined });
  });

  it('parses the body of an accepted error status by the schema', async () => {
    fetchMock.mockResolvedValue(answer(503, { name: 'degraded' }));

    await expect(requestJSON('/api/things', schema, { acceptedStatuses: [503] })).resolves.toEqual({ name: 'degraded' });
  });

  it.each([
    ['an unknown shape', answer(200, { name: 7 })],
    ['a body that is not JSON', new Response('<html></html>', { status: 200 })]
  ])('answers API_INVALID_ANSWER for %s', async (_case, response) => {
    fetchMock.mockResolvedValue(response);

    await expect(requestJSON('/api/things', schema)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('does not swallow an error that is not about the API', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => {
        throw new RangeError('broken runtime');
      }
    } as unknown as Response);

    await expect(requestJSON('/api/things', schema)).rejects.toThrow(RangeError);
  });

  it('gives nothing for a record the API does not have, and passes another failure on', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { name: 'Northwind' }));
    fetchMock.mockResolvedValueOnce(answer(404, { code: 'THING_NOT_FOUND' }));
    fetchMock.mockResolvedValueOnce(answer(500, {}));

    await expect(requestOptional('/api/things/7', schema)).resolves.toEqual({ name: 'Northwind' });
    await expect(requestOptional('/api/things/7', schema)).resolves.toBeUndefined();
    await expect(requestOptional('/api/things/7', schema)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
  });
});
