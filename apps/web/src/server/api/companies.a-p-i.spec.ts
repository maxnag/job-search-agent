import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { companiesAPI } from './companies.a-p-i';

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

describe('companiesAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const COMPANY = {
    companyKey: 'acme',
    name: 'Acme',
    vacancies: 1,
    closed: 0,
    fit: 1,
    almost: 0,
    interested: 0,
    applied: 0,
    countries: ['IL'],
    sources: [{ sourceId: 3, name: 'Acme' }],
    lastSeenAt: '2026-11-28T06:00:00.000Z',
    isViewed: false
  };
  const COMPANY_BODY = {
    company_key: 'acme',
    name: 'Acme',
    vacancies: 1,
    closed: 0,
    fit: 1,
    almost: 0,
    interested: 0,
    applied: 0,
    countries: ['IL'],
    sources: [{ source_id: 3, name: 'Acme' }],
    last_seen_at: '2026-11-28T06:00:00.000Z',
    is_viewed: false
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('reads a page of companies with the query and one company by its encoded key', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { total: 1, page: 1, page_size: 25, companies: [COMPANY_BODY] }));
    fetchMock.mockResolvedValueOnce(answer(200, COMPANY_BODY));

    await expect(companiesAPI.list(new URLSearchParams('matched=true'))).resolves.toMatchObject({ total: 1 });
    await expect(companiesAPI.get('check point')).resolves.toEqual(COMPANY);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/companies?matched=true'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/companies/check%20point'));
  });

  it('answers nothing for a company the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, { code: 'COMPANY_NOT_FOUND' }));

    await expect(companiesAPI.get('nobody')).resolves.toBeUndefined();
  });
});
