import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { applicationsAPI } from './applications.a-p-i';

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

describe('applicationsAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const CARD = {
    applicationId: 12,
    status: 'interview',
    channel: null,
    appliedAt: '2026-11-20T09:00:00.000Z',
    statusAt: '2026-11-25',
    isViewed: false,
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
    events: [{ applicationEventId: 1, status: 'applied', at: '2026-11-20', note: null, source: 'web', jobMailMessageId: null }]
  };
  const CARD_BODY = {
    application_id: 12,
    status: 'interview',
    channel: null,
    applied_at: '2026-11-20T09:00:00.000Z',
    status_at: '2026-11-25',
    is_viewed: false,
    vacancy: {
      vacancy_id: 7,
      title: 'Backend Developer',
      company: 'Northwind',
      company_key: 'northwind',
      city: null,
      country: 'IL',
      stage: 'extracted',
      apply_url: 'https://careers.example.com/jobs/7'
    },
    resume: null,
    events: [{ application_event_id: 1, status: 'applied', at: '2026-11-20', note: null, source: 'web', job_mail_message_id: null }]
  };
  const PAGE = { total: 0, page: 1, page_size: 25, applications: [] };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('asks for a page of the list with the query as given, none when there is none', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answer(200, PAGE)));

    await expect(applicationsAPI.list(new URLSearchParams('status=offer&channel=none'))).resolves.toEqual({
      total: 0,
      page: 1,
      pageSize: 25,
      applications: []
    });
    await applicationsAPI.list(new URLSearchParams());

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/applications?status=offer&channel=none'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/applications'));
  });

  it('refuses a page of an unknown shape', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 'many' }));

    await expect(applicationsAPI.list(new URLSearchParams())).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('reads a card, none for an application the API does not have, and passes another failure on', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, CARD_BODY));
    fetchMock.mockResolvedValueOnce(answer(404, { code: 'APPLICATION_NOT_FOUND' }));
    fetchMock.mockResolvedValueOnce(answer(500, {}));

    await expect(applicationsAPI.get(12)).resolves.toEqual(CARD);
    await expect(applicationsAPI.get(12)).resolves.toBeUndefined();
    await expect(applicationsAPI.get(12)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/applications/12'));
  });

  it('posts a status as JSON and answers the card', async () => {
    fetchMock.mockResolvedValue(answer(201, CARD_BODY));

    await expect(
      applicationsAPI.addEvent(12, { status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-25', note: 'call' })
    ).resolves.toEqual(CARD);

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/applications/12/events'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ status: 'interview', at: '2026-11-25', note: 'call' }));
  });

  it('answers API_ERROR with the code of the API for a status it refuses', async () => {
    fetchMock.mockResolvedValue(answer(400, { code: 'VALIDATION_FAILED' }));

    await expect(applicationsAPI.addEvent(12, { status: ApplicationStatusEnum.OFFER, at: '2026-11-30' })).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR,
      apiCode: 'VALIDATION_FAILED'
    });
  });

  it('patches the channel and answers the card', async () => {
    fetchMock.mockResolvedValue(answer(200, { ...CARD_BODY, channel: 'email' }));

    await expect(applicationsAPI.setChannel(12, ApplicationChannelEnum.EMAIL)).resolves.toMatchObject({ channel: 'email' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/applications/12'));
    expect(init?.method).toBe('PATCH');
    expect(init?.body).toBe(JSON.stringify({ channel: 'email' }));
  });

  it('answers API_NOT_FOUND for a channel of an application the API does not have', async () => {
    fetchMock.mockResolvedValue(answer(404, {}));

    await expect(applicationsAPI.setChannel(12, ApplicationChannelEnum.EMAIL)).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_NOT_FOUND
    });
  });
});
