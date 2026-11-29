'use server';

import { revalidatePath } from 'next/cache';

import { validateResumeForm } from '@/resumes/resume-form.validator';
import { ResumeUploadErrorEnum } from '@/resumes/resume-upload-error.enum';
import type { IResumeUploadState } from '@/resumes/resume-upload-state.interface';
import { APIClientError } from '@/server/a-p-i-client.error';
import { resumesAPI } from '@/server/api/resumes.a-p-i';

/**
 * Codes the API refuses an upload with, and what the form says
 *
 * @type {Readonly<Record<string, ResumeUploadErrorEnum>>}
 */
const ERRORS: Readonly<Record<string, ResumeUploadErrorEnum>> = {
  REQUEST_INVALID: ResumeUploadErrorEnum.PROFILE_REQUIRED,
  RESUME_FILE_INVALID: ResumeUploadErrorEnum.FILE_INVALID,
  RESUME_FORMAT_UNSUPPORTED: ResumeUploadErrorEnum.FILE_INVALID,
  RESUME_PDF_NO_TEXT: ResumeUploadErrorEnum.NO_TEXT,
  RESUME_NOT_RECOGNIZED: ResumeUploadErrorEnum.NOT_RESUME,
  RESUME_EXTRACTION_FAILED: ResumeUploadErrorEnum.EXTRACTION_FAILED
};

/**
 * Server Action of the upload form: the file goes to the API, which imports it as `cv:import` does and matches the
 * vacancies against it again. The section and the lists of vacancies and companies render anew — the verdicts changed
 *
 * @param {IResumeUploadState} _previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<IResumeUploadState>}
 */
export async function uploadResumeAction(_previous: IResumeUploadState, form: FormData): Promise<IResumeUploadState> {
  const fields = validateResumeForm(form.get('file'), form.get('profile'));

  if (Array.isArray(fields)) {
    return { answer: null, error: fields[0] ?? ResumeUploadErrorEnum.FAILED };
  }

  try {
    const answer = await resumesAPI.upload(fields.file, fields.profile);

    revalidatePath('/[locale]', 'layout');

    return { answer, error: null };
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Resume not uploaded', code: error.code, apiCode: error.apiCode });

      return { answer: null, error: (error.apiCode === undefined ? undefined : ERRORS[error.apiCode]) ?? ResumeUploadErrorEnum.FAILED };
    }

    throw error;
  }
}
