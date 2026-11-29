import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SourceCandidateDecisionEnum } from '@job-agent/shared';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { sourcesAPI } from './sources.a-p-i';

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

describe('sourcesAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('reads the sources and the candidates with their queries', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, []));
    fetchMock.mockResolvedValueOnce(answer(200, []));

    await sourcesAPI.list(new URLSearchParams('active=true'));
    await sourcesAPI.candidates(new URLSearchParams());

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/sources?active=true'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/sources/candidates'));
  });

  it('adds a source and keeps the code the API refused it with', async () => {
    fetchMock.mockResolvedValue(answer(422, { code: 'SOURCE_BOARD_UNREADABLE', message: 'The board was not read' }));

    await expect(sourcesAPI.add('https://jobs.lever.co/nobody')).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR,
      apiCode: 'SOURCE_BOARD_UNREADABLE'
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/sources'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ url: 'https://jobs.lever.co/nobody' }));
  });

  it('posts a decision about a candidate', async () => {
    fetchMock.mockResolvedValue(answer(200, { status: 'added', sourceId: 31 }));

    await expect(sourcesAPI.decideCandidate(7, SourceCandidateDecisionEnum.ADD)).resolves.toEqual({ status: 'added', sourceId: 31 });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/sources/candidates/7/decision'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ decision: 'add' }));
  });
});
