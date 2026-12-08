import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ResumeImportStatusEnum } from '@job-agent/shared';

import { ResumeUploadErrorEnum } from '@/resumes/resume-upload-error.enum';
import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { resumesAPI } from '@/server/api/resumes.a-p-i';

import { TEST_REQUEST_ID } from '../../../../test/server-logger.mock';
import { uploadResumeAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/server/api/resumes.a-p-i', () => ({ resumesAPI: { upload: vi.fn() } }));

const ANSWER = {
  status: ResumeImportStatusEnum.CREATED,
  profile: 'developer',
  resumeId: 9,
  summary: null,
  verdicts: { fit: 1, almost: 2, no_fit: 3 },
  notifiable: 0
};

/**
 * The upload form
 *
 * @param {File | null} file
 * @param {string} profile
 *
 * @returns {FormData}
 */
function form(file: File | null, profile: string): FormData {
  const data = new FormData();

  if (file) {
    data.set('file', file);
  }

  data.set('profile', profile);

  return data;
}

describe('uploadResumeAction', () => {
  const BEFORE = { answer: null, error: null };
  const PDF = new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' });

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(resumesAPI.upload).mockReset();
  });

  it('uploads a checked PDF and renders the whole web anew — the verdicts changed', async () => {
    vi.mocked(resumesAPI.upload).mockResolvedValue(ANSWER);

    await expect(uploadResumeAction(BEFORE, form(PDF, ' developer '))).resolves.toEqual({ answer: ANSWER, error: null });
    expect(resumesAPI.upload).toHaveBeenCalledWith(PDF, 'developer');
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]', 'layout');
  });

  it.each([
    ['no file', null, 'developer', ResumeUploadErrorEnum.FILE_REQUIRED],
    ['no profile', PDF, ' ', ResumeUploadErrorEnum.PROFILE_REQUIRED]
  ])('refuses %s before the API is asked', async (_case, file, profile, error) => {
    await expect(uploadResumeAction(BEFORE, form(file, profile))).resolves.toEqual({ answer: null, error });
    expect(resumesAPI.upload).not.toHaveBeenCalled();
  });

  it.each([
    ['RESUME_NOT_RECOGNIZED', ResumeUploadErrorEnum.NOT_RESUME],
    ['RESUME_PDF_NO_TEXT', ResumeUploadErrorEnum.NO_TEXT],
    ['RESUME_EXTRACTION_FAILED', ResumeUploadErrorEnum.EXTRACTION_FAILED],
    ['RESUME_FILE_INVALID', ResumeUploadErrorEnum.FILE_INVALID],
    [undefined, ResumeUploadErrorEnum.FAILED]
  ])('tells why the API refused the file — %s', async (apiCode, error) => {
    vi.mocked(resumesAPI.upload).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_ERROR, 'refused', undefined, apiCode));

    await expect(uploadResumeAction(BEFORE, form(PDF, 'developer'))).resolves.toEqual({ answer: null, error, requestId: TEST_REQUEST_ID });
  });

  it('passes on a failure that is not of the API', async () => {
    vi.mocked(resumesAPI.upload).mockRejectedValue(new Error('bug'));

    await expect(uploadResumeAction(BEFORE, form(PDF, 'developer'))).rejects.toThrow('bug');
  });
});
