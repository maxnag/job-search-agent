import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { resumesAPI } from './resumes.a-p-i';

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

describe('resumesAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('reads the versions and the profiles', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(200, [
        {
          resume_id: 9,
          profile: 'developer',
          file_name: 'cv.pdf',
          uploaded_at: '2026-11-28T07:00:00.000Z',
          is_current: true,
          experience_years: 12.5,
          model: 'claude-haiku-5-5',
          has_contacts: false,
          is_viewed: false
        }
      ])
    );
    fetchMock.mockResolvedValueOnce(answer(200, ['developer']));

    await expect(resumesAPI.list(new URLSearchParams('sort=id&order=asc'))).resolves.toEqual([
      {
        resumeId: 9,
        profile: 'developer',
        fileName: 'cv.pdf',
        uploadedAt: '2026-11-28T07:00:00.000Z',
        isCurrent: true,
        experienceYears: 12.5,
        model: 'claude-haiku-5-5',
        hasContacts: false,
        isViewed: false
      }
    ]);
    await expect(resumesAPI.profiles()).resolves.toEqual(['developer']);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/resumes?sort=id&order=asc'));
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/resumes/profiles'));
  });

  it('uploads a resume as a form with the file and the profile', async () => {
    fetchMock.mockResolvedValue(
      answer(201, {
        status: 'created',
        profile: 'developer',
        resume_id: 9,
        summary: { experience_years: 12.5, skills: [], languages: [] },
        verdicts: { fit: 1, almost: 2, no_fit: 3 },
        notifiable: 0
      })
    );

    await expect(resumesAPI.upload(new File(['%PDF-1.7'], 'cv.pdf'), 'developer')).resolves.toMatchObject({
      resumeId: 9,
      summary: { experienceYears: 12.5 }
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const body = init?.body as FormData;

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/resumes'));
    expect(init?.method).toBe('POST');
    expect(body.get('profile')).toBe('developer');
    expect((body.get('file') as File).name).toBe('cv.pdf');
  });

  it('passes the PDF of a version on and answers nothing for one without its file', async () => {
    const pdf = new Response('%PDF-1.7', { status: 200, headers: { 'Content-Type': 'application/pdf' } });

    fetchMock.mockResolvedValueOnce(pdf);
    fetchMock.mockResolvedValueOnce(answer(404, { code: 'RESUME_FILE_NOT_FOUND' }));

    await expect(resumesAPI.file(4)).resolves.toBe(pdf);
    await expect(resumesAPI.file(5)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/resumes/4/file'));
  });

  it('answers API_UNAVAILABLE when the PDF cannot be asked for', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(resumesAPI.file(4)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_UNAVAILABLE });
  });

  it('answers API_ERROR when the API fails to send the PDF', async () => {
    fetchMock.mockResolvedValue(answer(500, {}));

    await expect(resumesAPI.file(4)).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
  });
});
