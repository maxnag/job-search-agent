import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { vacanciesAPI } from './vacancies.a-p-i';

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

describe('vacanciesAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const PAGE = { total: 0, page: 1, page_size: 25, vacancies: [] };
  const CARD = {
    vacancy_id: 7,
    title: 'Backend Developer',
    company: 'Northwind',
    company_key: 'northwind',
    city: null,
    country: 'IL',
    work_mode: null,
    level: null,
    stage: 'extracted',
    skip_reason: null,
    source: 'Northwind',
    url: 'https://careers.example.com/jobs/7',
    text_url: 'https://boards.example.com/northwind/7',
    first_seen_at: '2026-11-20T10:00:00.000Z',
    last_seen_at: '2026-11-20T10:00:00.000Z',
    closed_at: null,
    is_viewed: false,
    extraction: null,
    matches: [],
    actions: [],
    application: null,
    similar_applications: [
      {
        application_id: 3,
        vacancy_id: 5,
        title: 'Backend Developer',
        company: 'Northwind.io',
        url: 'https://boards.example.com/northwind/5',
        applied_at: '2026-11-18T08:00:00.000Z',
        status: 'responded'
      }
    ],
    apply: { url: 'https://careers.example.com/jobs/7', channel: 'form', profiles: [], autofill: { ats: 'greenhouse' } }
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('asks for a page of the list with the query as given', async () => {
    fetchMock.mockResolvedValue(answer(200, PAGE));

    await expect(vacanciesAPI.list(new URLSearchParams('country=IL&country=UA&page=2'))).resolves.toEqual({
      total: 0,
      page: 1,
      pageSize: 25,
      vacancies: []
    });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies?country=IL&country=UA&page=2'));
  });

  it('asks for the list without a query when there is none', async () => {
    fetchMock.mockResolvedValue(answer(200, PAGE));

    await vacanciesAPI.list(new URLSearchParams());

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies'));
  });

  it('refuses a page of an unknown shape', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 'many' }));

    await expect(vacanciesAPI.list(new URLSearchParams())).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('asks for the values of the filters', async () => {
    fetchMock.mockResolvedValue(
      answer(200, { sources: [{ source_id: 3, name: 'Northwind' }], countries: ['IL'], cities: [{ country: 'IL', city: 'Haifa' }] })
    );

    await expect(vacanciesAPI.filterOptions()).resolves.toEqual({
      sources: [{ sourceId: 3, name: 'Northwind' }],
      countries: ['IL'],
      cities: [{ country: 'IL', city: 'Haifa' }]
    });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/filters'));
  });

  it('reads a card', async () => {
    fetchMock.mockResolvedValue(answer(200, CARD));

    await expect(vacanciesAPI.get(7)).resolves.toEqual({
      vacancyId: 7,
      title: 'Backend Developer',
      company: 'Northwind',
      companyKey: 'northwind',
      city: null,
      country: 'IL',
      workMode: null,
      level: null,
      stage: 'extracted',
      skipReason: null,
      source: 'Northwind',
      url: 'https://careers.example.com/jobs/7',
      textURL: 'https://boards.example.com/northwind/7',
      firstSeenAt: '2026-11-20T10:00:00.000Z',
      lastSeenAt: '2026-11-20T10:00:00.000Z',
      closedAt: null,
      isViewed: false,
      extraction: null,
      matches: [],
      actions: [],
      application: null,
      similarApplications: [
        {
          applicationId: 3,
          vacancyId: 5,
          title: 'Backend Developer',
          company: 'Northwind.io',
          url: 'https://boards.example.com/northwind/5',
          appliedAt: '2026-11-18T08:00:00.000Z',
          status: 'responded'
        }
      ],
      apply: { url: 'https://careers.example.com/jobs/7', channel: 'form', profiles: [], autofill: { ats: 'greenhouse' } }
    });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/7'));
  });

  it('gives no card for a vacancy the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, { code: 'VACANCY_NOT_FOUND' }));

    await expect(vacanciesAPI.get(7)).resolves.toBeUndefined();
  });

  it('passes another failure of a card on', async () => {
    fetchMock.mockResolvedValue(answer(500, {}));

    await expect(vacanciesAPI.get(7)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
  });

  it('posts a choice as JSON', async () => {
    fetchMock.mockResolvedValue(answer(200, { kind: 'applied', recorded: true, application_id: 12 }));

    await expect(
      vacanciesAPI.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, channel: ApplicationChannelEnum.EMAIL })
    ).resolves.toEqual({
      kind: 'applied',
      recorded: true,
      applicationId: 12
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/7/actions'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ kind: 'applied', channel: 'email' }));
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
  });

  it('sends the profile of an application as profile_id', async () => {
    fetchMock.mockResolvedValue(answer(200, { kind: 'applied', recorded: true, application_id: 12 }));

    await vacanciesAPI.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, channel: ApplicationChannelEnum.EMAIL, profileId: 3 });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ kind: 'applied', channel: 'email', profile_id: 3 }));
  });

  it('answers API_NOT_FOUND for a choice about a vacancy the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, {}));

    await expect(vacanciesAPI.recordAction(7, { kind: VacancyActionKindEnum.APPLIED })).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_NOT_FOUND
    });
  });

  it('sends a pasted text to the API and reads the card of its vacancy', async () => {
    const body = { url: 'https://careers.example.com/jobs/7', page_title: 'Backend Developer', text: 'Northwind is hiring' };

    fetchMock.mockResolvedValue(answer(200, CARD));

    await expect(vacanciesAPI.addFromText(body)).resolves.toMatchObject({ vacancyId: 7, company: 'Northwind' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/from-text'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify(body));
  });

  it('asks the API to fill in the form of a vacancy, with the long timeout', async () => {
    fetchMock.mockResolvedValue(answer(200, { ats: 'lever', filled: ['email', 'resume'], missing: ['city'] }));

    await expect(vacanciesAPI.fillApplyForm(7, 3)).resolves.toEqual({
      ats: 'lever',
      filled: ['email', 'resume'],
      missing: ['city']
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/7/apply-form'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ profile_id: 3 }));
  });

  it('refuses an answer of the form with a field it does not know', async () => {
    fetchMock.mockResolvedValue(answer(200, { ats: 'lever', filled: ['website'], missing: [] }));

    await expect(vacanciesAPI.fillApplyForm(7, 3)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('passes the code the API refused a form with on', async () => {
    fetchMock.mockResolvedValue(answer(502, { code: 'APPLY_FORM_NOT_FOUND', message: 'The form did not appear' }));

    await expect(vacanciesAPI.fillApplyForm(7, 3)).rejects.toMatchObject({ apiCode: 'APPLY_FORM_NOT_FOUND' });
  });
});
