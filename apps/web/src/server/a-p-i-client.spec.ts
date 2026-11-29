import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationStatusEnum, SourceCandidateDecisionEnum, VacancyActionKindEnum } from '@job-agent/shared';

import {
  addApplicationEvent,
  addSource,
  decideSourceCandidate,
  getAPIHealth,
  getApplication,
  getApplications,
  getCompanies,
  getCompany,
  getResumeFile,
  getResumeProfiles,
  getResumes,
  getSourceCandidates,
  getSources,
  getVacancies,
  getVacancy,
  getVacancyFilterOptions,
  recordVacancyAction,
  setApplicationChannel,
  uploadResume
} from './a-p-i-client';
import { APIErrorCodeEnum } from './a-p-i-error-code.enum';
import { APIHealthStatusEnum } from './a-p-i-health-status.enum';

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

describe('getAPIHealth', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it('asks /health of the configured API, never from the cache, with a time limit', async () => {
    fetchMock.mockResolvedValue(answer(200, { status: 'ok' }));

    await getAPIHealth();

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/health'));
    expect(init?.cache).toBe('no-store');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('is OK when the API answers ok', async () => {
    fetchMock.mockResolvedValue(answer(200, { status: 'ok', checks: { postgres: 'up' } }));

    await expect(getAPIHealth()).resolves.toBe(APIHealthStatusEnum.OK);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('is DEGRADED when the API answers 503 — it runs, a dependency does not', async () => {
    fetchMock.mockResolvedValue(answer(503, { status: 'error' }));

    await expect(getAPIHealth()).resolves.toBe(APIHealthStatusEnum.DEGRADED);
  });

  it.each([
    ['not reachable', new TypeError('fetch failed'), APIErrorCodeEnum.API_UNAVAILABLE],
    ['too slow', new DOMException('The operation timed out', 'TimeoutError'), APIErrorCodeEnum.API_TIMEOUT]
  ])('is DOWN when the API is %s, and warns with the code only', async (_case, error, code) => {
    fetchMock.mockRejectedValue(error);

    await expect(getAPIHealth()).resolves.toBe(APIHealthStatusEnum.DOWN);
    expect(warnSpy).toHaveBeenCalledWith({ message: 'API health check failed', code });
  });

  it('is DOWN when the API answers another error status', async () => {
    fetchMock.mockResolvedValue(answer(500, { status: 'error' }));

    await expect(getAPIHealth()).resolves.toBe(APIHealthStatusEnum.DOWN);
    expect(warnSpy).toHaveBeenCalledWith({ message: 'API health check failed', code: APIErrorCodeEnum.API_ERROR });
  });

  it.each([
    ['an unknown status', { status: 'maybe' }],
    ['no status', {}]
  ])('is DOWN when the answer has %s', async (_case, body) => {
    fetchMock.mockResolvedValue(answer(200, body));

    await expect(getAPIHealth()).resolves.toBe(APIHealthStatusEnum.DOWN);
    expect(warnSpy).toHaveBeenCalledWith({
      message: 'API health check failed',
      code: APIErrorCodeEnum.API_INVALID_ANSWER
    });
  });

  it('is DOWN when the body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html></html>', { status: 200 }));

    await expect(getAPIHealth()).resolves.toBe(APIHealthStatusEnum.DOWN);
  });

  it('does not swallow an error that is not about the API', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => {
        throw new RangeError('broken runtime');
      }
    } as unknown as Response);

    await expect(getAPIHealth()).rejects.toThrow(RangeError);
  });
});

describe('the vacancies of the API', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const PAGE = { total: 0, page: 1, pageSize: 25, vacancies: [] };
  const CARD = {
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
    textURL: null,
    firstSeenAt: '2026-11-20T10:00:00.000Z',
    lastSeenAt: '2026-11-20T10:00:00.000Z',
    closedAt: null,
    extraction: null,
    matches: [],
    actions: [],
    application: null,
    apply: { url: 'https://careers.example.com/jobs/7', channel: 'form', profiles: [] }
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

    await expect(getVacancies(new URLSearchParams('country=IL&country=UA&page=2'))).resolves.toEqual(PAGE);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies?country=IL&country=UA&page=2'));
  });

  it('asks for the list without a query when there is none', async () => {
    fetchMock.mockResolvedValue(answer(200, PAGE));

    await getVacancies(new URLSearchParams());

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies'));
  });

  it('refuses a page of an unknown shape', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 'many' }));

    await expect(getVacancies(new URLSearchParams())).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('asks for the values of the filters', async () => {
    const options = { sources: [{ sourceId: 3, name: 'Northwind' }], countries: ['IL'], cities: [{ country: 'IL', city: 'Haifa' }] };

    fetchMock.mockResolvedValue(answer(200, options));

    await expect(getVacancyFilterOptions()).resolves.toEqual(options);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/filters'));
  });

  it('reads a card', async () => {
    fetchMock.mockResolvedValue(answer(200, CARD));

    await expect(getVacancy(7)).resolves.toEqual(CARD);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/vacancies/7'));
  });

  it('gives no card for a vacancy the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, { code: 'VACANCY_NOT_FOUND' }));

    await expect(getVacancy(7)).resolves.toBeUndefined();
  });

  it('passes another failure of a card on', async () => {
    fetchMock.mockResolvedValue(answer(500, {}));

    await expect(getVacancy(7)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
  });

  it('posts a choice as JSON', async () => {
    fetchMock.mockResolvedValue(answer(200, { kind: 'applied', recorded: true, applicationId: 12 }));

    await expect(recordVacancyAction(7, { kind: VacancyActionKindEnum.APPLIED, channel: ApplicationChannelEnum.EMAIL })).resolves.toEqual({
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

  it('answers API_NOT_FOUND for a choice about a vacancy the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, {}));

    await expect(recordVacancyAction(7, { kind: VacancyActionKindEnum.APPLIED })).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_NOT_FOUND
    });
  });
});

describe('the companies, sources and resumes of the API', () => {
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
    lastSeenAt: '2026-11-28T06:00:00.000Z'
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('reads a page of companies with the query and one company by its encoded key', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { total: 1, page: 1, pageSize: 25, companies: [COMPANY] }));
    fetchMock.mockResolvedValueOnce(answer(200, COMPANY));

    await expect(getCompanies(new URLSearchParams('matched=true'))).resolves.toMatchObject({ total: 1 });
    await expect(getCompany('check point')).resolves.toEqual(COMPANY);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/companies?matched=true'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/companies/check%20point'));
  });

  it('answers nothing for a company the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, { code: 'COMPANY_NOT_FOUND' }));

    await expect(getCompany('nobody')).resolves.toBeUndefined();
  });

  it('reads the sources and the candidates with their queries', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, []));
    fetchMock.mockResolvedValueOnce(answer(200, []));

    await getSources(new URLSearchParams('active=true'));
    await getSourceCandidates(new URLSearchParams());

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/sources?active=true'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/sources/candidates'));
  });

  it('adds a source and keeps the code the API refused it with', async () => {
    fetchMock.mockResolvedValue(answer(422, { code: 'SOURCE_BOARD_UNREADABLE', message: 'The board was not read' }));

    await expect(addSource('https://jobs.lever.co/nobody')).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR,
      apiCode: 'SOURCE_BOARD_UNREADABLE'
    });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ url: 'https://jobs.lever.co/nobody' }));
  });

  it('posts a decision about a candidate', async () => {
    fetchMock.mockResolvedValue(answer(200, { status: 'added', sourceId: 31 }));

    await expect(decideSourceCandidate(7, SourceCandidateDecisionEnum.ADD)).resolves.toEqual({ status: 'added', sourceId: 31 });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/sources/candidates/7/decision'));
  });

  it('reads the versions and the profiles', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, []));
    fetchMock.mockResolvedValueOnce(answer(200, ['developer']));

    await expect(getResumes()).resolves.toEqual([]);
    await expect(getResumeProfiles()).resolves.toEqual(['developer']);
  });

  it('uploads a resume as a form with the file and the profile', async () => {
    fetchMock.mockResolvedValue(
      answer(201, {
        status: 'created',
        profile: 'developer',
        resumeId: 9,
        summary: null,
        verdicts: { fit: 1, almost: 2, no_fit: 3 },
        notifiable: 0
      })
    );

    await uploadResume(new File(['%PDF-1.7'], 'cv.pdf'), 'developer');

    const body = fetchMock.mock.calls[0]?.[1]?.body as FormData;

    expect(body.get('profile')).toBe('developer');
    expect((body.get('file') as File).name).toBe('cv.pdf');
  });

  it('passes the PDF of a version on and answers nothing for one without its file', async () => {
    const pdf = new Response('%PDF-1.7', { status: 200, headers: { 'Content-Type': 'application/pdf' } });

    fetchMock.mockResolvedValueOnce(pdf);
    fetchMock.mockResolvedValueOnce(answer(404, { code: 'RESUME_FILE_NOT_FOUND' }));

    await expect(getResumeFile(4)).resolves.toBe(pdf);
    await expect(getResumeFile(5)).resolves.toBeUndefined();
  });

  it('answers API_UNAVAILABLE when the PDF cannot be asked for', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(getResumeFile(4)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_UNAVAILABLE });
  });
});

describe('the applications of the API', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const CARD = {
    applicationId: 12,
    status: 'interview',
    channel: null,
    appliedAt: '2026-11-20T09:00:00.000Z',
    statusAt: '2026-11-25',
    vacancy: {
      vacancyId: 7,
      title: 'Backend Developer',
      company: 'Northwind',
      companyKey: 'northwind',
      city: null,
      country: 'IL',
      stage: 'extracted',
      applyURL: 'https://careers.example.com/jobs/7'
    },
    resume: null,
    events: [{ applicationEventId: 1, status: 'applied', at: '2026-11-20', note: null }]
  };
  const PAGE = { total: 0, page: 1, pageSize: 25, applications: [] };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('asks for a page of the list with the query as given, none when there is none', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answer(200, PAGE)));

    await expect(getApplications(new URLSearchParams('status=offer&channel=none'))).resolves.toEqual(PAGE);
    await getApplications(new URLSearchParams());

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/applications?status=offer&channel=none'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/applications'));
  });

  it('refuses a page of an unknown shape', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 'many' }));

    await expect(getApplications(new URLSearchParams())).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('reads a card, none for an application the API does not have, and passes another failure on', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, CARD));
    fetchMock.mockResolvedValueOnce(answer(404, { code: 'APPLICATION_NOT_FOUND' }));
    fetchMock.mockResolvedValueOnce(answer(500, {}));

    await expect(getApplication(12)).resolves.toEqual(CARD);
    await expect(getApplication(12)).resolves.toBeUndefined();
    await expect(getApplication(12)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/applications/12'));
  });

  it('posts a status as JSON and answers the card', async () => {
    fetchMock.mockResolvedValue(answer(201, CARD));

    await expect(addApplicationEvent(12, { status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-25', note: 'call' })).resolves.toEqual(
      CARD
    );

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/applications/12/events'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ status: 'interview', at: '2026-11-25', note: 'call' }));
  });

  it('answers API_ERROR with the code of the API for a status it refuses', async () => {
    fetchMock.mockResolvedValue(answer(400, { code: 'VALIDATION_FAILED' }));

    await expect(addApplicationEvent(12, { status: ApplicationStatusEnum.OFFER, at: '2026-11-30' })).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR,
      apiCode: 'VALIDATION_FAILED'
    });
  });

  it('patches the channel and answers the card', async () => {
    fetchMock.mockResolvedValue(answer(200, { ...CARD, channel: 'email' }));

    await expect(setApplicationChannel(12, ApplicationChannelEnum.EMAIL)).resolves.toMatchObject({ channel: 'email' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/applications/12'));
    expect(init?.method).toBe('PATCH');
    expect(init?.body).toBe(JSON.stringify({ channel: 'email' }));
  });

  it('answers API_NOT_FOUND for a channel of an application the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, {}));

    await expect(setApplicationChannel(12, ApplicationChannelEnum.EMAIL)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_NOT_FOUND });
  });
});
