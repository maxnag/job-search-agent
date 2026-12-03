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

  it('switches a source', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { source_id: 3, is_active: false }));

    await expect(sourcesAPI.setActive(3, false)).resolves.toEqual({ sourceId: 3, isActive: false });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/sources/3'));
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'PATCH', body: JSON.stringify({ is_active: false }) });
  });

  it('reads a source and a candidate from the names of the API', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(200, [
        {
          source_id: 3,
          name: 'Acme',
          url: 'https://job-boards.greenhouse.io/acme',
          fetch_mode: 'ats',
          is_active: true,
          status: 'ok',
          last_scan_at: '2026-11-28T06:00:00.000Z',
          last_error: null,
          last_vacancy_at: null,
          vacancies: 16,
          open_vacancies: 12,
          fit: 2,
          almost: 3,
          is_viewed: false
        }
      ])
    );
    fetchMock.mockResolvedValueOnce(
      answer(200, [
        {
          source_candidate_id: 7,
          ats_kind: 'lever',
          board: 'northwind',
          board_url: 'https://jobs.lever.co/northwind',
          company: 'Northwind',
          status: 'added',
          positions: 20,
          matching: 4,
          unknown: 1,
          examples: ['Senior Backend Engineer'],
          checked_at: '2026-11-27T10:00:00.000Z',
          notified_at: null,
          is_viewed: false,
          source: { source_id: 31, name: 'Northwind' }
        }
      ])
    );

    await expect(sourcesAPI.list(new URLSearchParams())).resolves.toEqual([
      {
        sourceId: 3,
        name: 'Acme',
        url: 'https://job-boards.greenhouse.io/acme',
        fetchMode: 'ats',
        isActive: true,
        status: 'ok',
        lastScanAt: '2026-11-28T06:00:00.000Z',
        lastError: null,
        lastVacancyAt: null,
        vacancies: 16,
        openVacancies: 12,
        fit: 2,
        almost: 3,
        isViewed: false
      }
    ]);
    await expect(sourcesAPI.candidates(new URLSearchParams())).resolves.toEqual([
      {
        sourceCandidateId: 7,
        atsKind: 'lever',
        board: 'northwind',
        boardURL: 'https://jobs.lever.co/northwind',
        company: 'Northwind',
        status: 'added',
        positions: 20,
        matching: 4,
        unknown: 1,
        examples: ['Senior Backend Engineer'],
        checkedAt: '2026-11-27T10:00:00.000Z',
        notifiedAt: null,
        isViewed: false,
        source: { sourceId: 31, name: 'Northwind' }
      }
    ]);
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
    fetchMock.mockResolvedValue(answer(200, { status: 'added', source_id: 31 }));

    await expect(sourcesAPI.decideCandidate(7, SourceCandidateDecisionEnum.ADD)).resolves.toEqual({ status: 'added', sourceId: 31 });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/sources/candidates/7/decision'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ decision: 'add' }));
  });
});
