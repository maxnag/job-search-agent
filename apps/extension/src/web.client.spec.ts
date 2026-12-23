import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WEB_URL, chromeMock } from '../test/chrome.mock.js';
import { VACANCY } from '../test/pasted-vacancy.fixture.js';
import { analysePage } from './web.client.js';

const PAGE = { url: 'https://jobs.board.example/8', pageTitle: 'Data Engineer', text: 'Northwind is hiring' };

describe('analysePage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('chrome', chromeMock());
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('sends the page to the web UI of the manifest as JSON', async () => {
    fetchMock.mockResolvedValue(Response.json(VACANCY));

    await expect(analysePage(PAGE)).resolves.toEqual(VACANCY);

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toBe(`${WEB_URL}/api/pasted-vacancies`);
    expect(init).toMatchObject({ method: 'POST', headers: { 'content-type': 'application/json' } });
    expect(init?.body).toBe(JSON.stringify({ url: PAGE.url, page_title: PAGE.pageTitle, text: PAGE.text }));
  });

  it('passes the code and the request id of a refusal on', async () => {
    fetchMock.mockResolvedValue(Response.json({ code: 'VACANCY_NOT_POSTING', request_id: 'r-1' }, { status: 422 }));

    await expect(analysePage(PAGE)).rejects.toMatchObject({ code: 'VACANCY_NOT_POSTING', requestId: 'r-1' });
  });

  it.each([
    ['an answer that is no JSON', new Response('<html>', { status: 500 })],
    ['an empty answer', new Response('', { status: 200 })]
  ])('gives %s the general code', async (_name, response) => {
    fetchMock.mockResolvedValue(response);

    await expect(analysePage(PAGE)).rejects.toMatchObject({ code: 'general', requestId: undefined });
  });

  it.each([
    ['WEB_UNAVAILABLE', new TypeError('Failed to fetch')],
    ['API_TIMEOUT', new DOMException('late', 'TimeoutError')]
  ])('tells %s from a request that failed', async (code, error) => {
    fetchMock.mockRejectedValue(error);

    await expect(analysePage(PAGE)).rejects.toMatchObject({ code, cause: error });
  });
});
