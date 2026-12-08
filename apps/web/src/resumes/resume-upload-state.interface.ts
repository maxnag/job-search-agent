import type { ResumeUploadAnswerType } from '@/server/schemas/resume-upload-answer.schema';

import type { ResumeUploadErrorEnum } from './resume-upload-error.enum';

/**
 * What the upload form shows after send: the answer, or why it failed
 */
export interface IResumeUploadState {
  /**
   * The answer of the API
   *
   * @var {ResumeUploadAnswerType | null}
   */
  readonly answer: ResumeUploadAnswerType | null;

  /**
   * Why it failed
   *
   * @var {ResumeUploadErrorEnum | null}
   */
  readonly error: ResumeUploadErrorEnum | null;

  /**
   * Request id of a failure of the API — the form shows it under the error
   *
   * @var {string}
   */
  readonly requestId?: string;
}
