import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { resumesAPI } from '@/server/api/resumes.a-p-i';

import { GET } from './route';

vi.mock('@/server/api/resumes.a-p-i', () => ({ resumesAPI: { file: vi.fn() } }));

/**
 * Ask the route for a version
 *
 * @param {string} id
 *
 * @returns {Promise<Response>}
 */
async function get(id: string): Promise<Response> {
  return GET(new Request(`http://127.0.0.1:3001/api/resume-files/${id}`), { params: Promise.resolve({ id }) });
}

describe('GET /api/resume-files/[id]', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(resumesAPI.file).mockReset();
  });

  it('streams the PDF on with its type, size and name only', async () => {
    vi.mocked(resumesAPI.file).mockResolvedValue(
      new Response('%PDF-1.7', {
        headers: {
          'content-type': 'application/pdf',
          'content-length': '8',
          'content-disposition': "inline; filename*=UTF-8''cv.pdf",
          'x-powered-by': 'Express'
        }
      })
    );

    const response = await get('4');

    expect(resumesAPI.file).toHaveBeenCalledWith(4);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('content-disposition')).toBe("inline; filename*=UTF-8''cv.pdf");
    expect(response.headers.get('x-powered-by')).toBeNull();
    await expect(response.text()).resolves.toBe('%PDF-1.7');
  });

  it.each(['0', 'abc', '4.5'])('answers 404 for the id %s without asking the API', async id => {
    expect((await get(id)).status).toBe(404);
    expect(resumesAPI.file).not.toHaveBeenCalled();
  });

  it('answers 404 for a version without its file and 502 when the API fails', async () => {
    vi.mocked(resumesAPI.file).mockResolvedValueOnce(undefined);
    vi.mocked(resumesAPI.file).mockRejectedValueOnce(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    expect((await get('4')).status).toBe(404);
    expect((await get('4')).status).toBe(502);
  });

  it('passes on a failure that is not of the API', async () => {
    vi.mocked(resumesAPI.file).mockRejectedValue(new Error('bug'));

    await expect(get('4')).rejects.toThrow('bug');
  });
});
