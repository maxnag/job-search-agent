import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardAPI } from './dashboard.a-p-i';

vi.mock('next/server', () => ({ connection: vi.fn(async () => Promise.resolve()) }));

const COUNTS = { sent: 5, answered: 2, rejected: 1, interviews: 1, offers: 0 };

const BODY = {
  days: 7,
  bucket: 'day',
  applications: COUNTS,
  previous_applications: COUNTS,
  vacancies: { found: 40, matched: 6 },
  previous_vacancies: { found: 30, matched: 4 },
  application_statuses: { statuses: [{ status: 'rejected', count: 1 }], silent: 0, total: 1, answered: 1 },
  funnel: [{ source: 'found', target: 'matched', value: 6 }],
  activity: [{ at: '2026-12-15', vacancies: 9, applications: 1, answers: 0 }],
  stopped_sources: 2
};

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

describe('dashboardAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('asks for the period and the countries and gives the names of the web', async () => {
    fetchMock.mockResolvedValue(answer(200, BODY));

    await expect(dashboardAPI.get(30, ['none', 'IL'])).resolves.toEqual({
      days: 7,
      bucket: 'day',
      applications: COUNTS,
      previousApplications: COUNTS,
      vacancies: { found: 40, matched: 6 },
      previousVacancies: { found: 30, matched: 4 },
      applicationStatuses: { statuses: [{ status: 'rejected', count: 1 }], silent: 0, total: 1, answered: 1 },
      funnel: [{ source: 'found', target: 'matched', value: 6 }],
      activity: [{ at: '2026-12-15', vacancies: 9, applications: 1, answers: 0 }],
      stoppedSources: 2
    });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/dashboard?days=30&country=none&country=IL'));
  });

  it('refuses an answer of an unknown shape', async () => {
    fetchMock.mockResolvedValue(answer(200, { ...BODY, funnel: [{ source: 'somewhere', target: 'matched', value: 1 }] }));

    await expect(dashboardAPI.get(7, [])).rejects.toThrow();
  });
});
