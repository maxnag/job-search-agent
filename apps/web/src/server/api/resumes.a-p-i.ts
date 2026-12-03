import { connection } from 'next/server';
import 'server-only';

import { APIClientError } from '../a-p-i-client.error';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { webEnv } from '../env';
import { type ResumeProfilesType, resumeProfilesSchema } from '../schemas/resume-profiles.schema';
import { type ResumeUploadAnswerType, resumeUploadAnswerSchema } from '../schemas/resume-upload-answer.schema';
import { type ResumeVersionListType, resumeVersionListSchema } from '../schemas/resume-version-list.schema';
import { NOT_FOUND, requestJSON, requestRaw } from './request';

/**
 * The resumes of the API — `/api/resumes`
 */
export const resumesAPI = {
  /**
   * Every uploaded resume version, in the order the query asks for
   *
   * @param {URLSearchParams} query
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<ResumeVersionListType>}
   */
  list: async (query: URLSearchParams): Promise<ResumeVersionListType> => {
    await connection();

    return requestJSON(`/api/resumes?${query.toString()}`, resumeVersionListSchema);
  },

  /**
   * Names of the profiles
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<ResumeProfilesType>}
   */
  profiles: async (): Promise<ResumeProfilesType> => {
    await connection();

    return requestJSON('/api/resumes/profiles', resumeProfilesSchema);
  },

  /**
   * Upload a resume into a profile; the answer comes once the LLM read it and the vacancies are matched again
   *
   * @param {File} file
   * @param {string} profile
   *
   * @throws {APIClientError} If the API refuses the file (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<ResumeUploadAnswerType>}
   */
  upload: async (file: File, profile: string): Promise<ResumeUploadAnswerType> => {
    const form = new FormData();

    form.set('profile', profile);
    form.set('file', file, file.name);

    return requestJSON('/api/resumes', resumeUploadAnswerSchema, { method: 'POST', body: form, timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS });
  },

  /**
   * The PDF of a resume version as the API streams it — its body and headers go to the browser as they are; undefined
   * when the version or its file is not there
   *
   * @param {number} resumeId
   *
   * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT` or `API_ERROR`
   *
   * @returns {Promise<Response | undefined>}
   */
  file: async (resumeId: number): Promise<Response | undefined> => {
    await connection();

    const path = `/api/resumes/${resumeId}/file`;
    const response = await requestRaw(path);

    if (response.status === NOT_FOUND) {
      return undefined;
    }

    if (!response.ok) {
      throw new APIClientError(APIErrorCodeEnum.API_ERROR, `The API answered ${path} with ${response.status}`);
    }

    return response;
  }
};
