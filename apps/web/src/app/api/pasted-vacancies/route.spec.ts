import { afterEach, describe, expect, it, vi } from 'vitest';

import { EXTENSION_ORIGIN, HebrewRequirementEnum, VacancyMatchVerdictEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';

import { TEST_REQUEST_ID } from '../../../../test/server-logger.mock';
import { POST } from './route';

vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { addFromText: vi.fn() } }));

const BODY = { url: 'https://jobs.board.example/8', page_title: 'Data Engineer', text: 'Northwind is hiring' };

const CARD = {
  vacancyId: 8,
  title: 'Data Engineer',
  company: 'Northwind',
  extraction: {
    summary: 'Data pipelines.',
    programmingLanguages: [
      { name: 'Python', required: true },
      { name: 'Go', required: false }
    ],
    frameworks: ['Airflow'],
    yearsRequired: 4,
    hebrew: HebrewRequirementEnum.NONE
  },
  matches: [{ profile: 'main', verdict: VacancyMatchVerdictEnum.FIT, findings: [], notifiedAt: '2026-12-20T10:00:00.000Z' }]
} as unknown as VacancyCardType;

/**
 * Send a body to the route
 *
 * @param {unknown} body
 * @param {Record<string, string>} [headers] Over the ones the extension sends
 *
 * @returns {Promise<Response>}
 */
async function post(body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return POST(
    new Request('http://127.0.0.1:3001/api/pasted-vacancies', {
      method: 'POST',
      headers: { origin: EXTENSION_ORIGIN, 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    })
  );
}

describe('POST /api/pasted-vacancies', () => {
  afterEach(() => {
    vi.mocked(vacanciesAPI.addFromText).mockReset();
  });

  it('answers the extension with the essence, the requirements and the verdicts', async () => {
    vi.mocked(vacanciesAPI.addFromText).mockResolvedValue(CARD);

    const response = await post(BODY);

    expect(response.status).toBe(200);
    expect(vacanciesAPI.addFromText).toHaveBeenCalledWith(BODY);
    await expect(response.json()).resolves.toEqual({
      vacancy_id: 8,
      title: 'Data Engineer',
      company: 'Northwind',
      summary: 'Data pipelines.',
      required_languages: ['Python'],
      preferred_languages: ['Go'],
      frameworks: ['Airflow'],
      years_required: 4,
      hebrew: 'none',
      matches: [{ profile: 'main', verdict: 'fit', findings: [] }]
    });
  });

  it('answers a card without an extraction with empty requirements', async () => {
    vi.mocked(vacanciesAPI.addFromText).mockResolvedValue({ ...CARD, extraction: null });

    await expect((await post(BODY)).json()).resolves.toMatchObject({
      summary: '',
      required_languages: [],
      years_required: null,
      hebrew: null
    });
  });

  it.each([
    ['another site', 403, BODY, { origin: 'https://site.example' }],
    ['another extension', 403, BODY, { origin: 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }],
    ['a page without an origin', 403, BODY, { origin: 'null' }],
    ['a form', 415, 'url=x', { 'content-type': 'application/x-www-form-urlencoded' }],
    ['a body that is no JSON', 400, '{', {}],
    ['an address that is no page', 400, { ...BODY, url: 'javascript:alert(1)' }, {}]
  ])('refuses %s without asking the API', async (_name, status, body, headers) => {
    const response = await post(body, headers);

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ request_id: TEST_REQUEST_ID });
    expect(vacanciesAPI.addFromText).not.toHaveBeenCalled();
  });

  it.each([
    [
      'its own code for a text it refused',
      new APIClientError(APIErrorCodeEnum.API_ERROR, 'x', undefined, 'VACANCY_NOT_POSTING'),
      422,
      'VACANCY_NOT_POSTING'
    ],
    ['504 when it is late', new APIClientError(APIErrorCodeEnum.API_TIMEOUT, 'x'), 504, 'API_TIMEOUT'],
    ['502 when it does not run', new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'x'), 502, 'API_UNAVAILABLE']
  ])('passes a failure of the API on: %s', async (_name, error, status, code) => {
    vi.mocked(vacanciesAPI.addFromText).mockRejectedValue(error);

    const response = await post(BODY);

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ code, request_id: TEST_REQUEST_ID });
  });

  it('hides no failure of its own', async () => {
    vi.mocked(vacanciesAPI.addFromText).mockRejectedValue(new Error('broken'));

    await expect(post(BODY)).rejects.toThrow('broken');
  });
});
