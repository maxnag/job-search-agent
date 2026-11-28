import { z } from 'zod';

import { ResumeUploadErrorEnum } from './resume-upload-error.enum';

/**
 * Largest resume the web sends, in bytes — the default `RESUME_UPLOAD_MAX_BYTES` of the API; a larger file is refused
 * before it is sent
 *
 * @type {number}
 */
export const RESUME_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Longest profile name
 *
 * @type {number}
 */
const PROFILE_MAX_LENGTH = 100;

/**
 * A file of a form by its shape — a `File` of the browser, of jsdom or of the server runtime alike; `instanceof` fails
 * across them
 *
 * @param {unknown} value
 *
 * @returns {boolean}
 */
function isFile(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as File).name === 'string' &&
    typeof (value as File).size === 'number' &&
    typeof (value as File).arrayBuffer === 'function'
  );
}

/**
 * Every reason the check can give
 *
 * @type {ReadonlySet<string>}
 */
const ERROR_CODES: ReadonlySet<string> = new Set(Object.values(ResumeUploadErrorEnum));

/**
 * The upload form: a PDF and the name of its profile
 */
const resumeFormSchema = z.object({
  file: z
    .custom<File>(isFile, { error: ResumeUploadErrorEnum.FILE_REQUIRED })
    .refine(file => file.size > 0, ResumeUploadErrorEnum.FILE_REQUIRED)
    .refine(file => file.name.toLowerCase().endsWith('.pdf'), ResumeUploadErrorEnum.FILE_INVALID)
    .refine(file => file.size <= RESUME_MAX_BYTES, ResumeUploadErrorEnum.FILE_TOO_LARGE),
  profile: z
    .string({ error: ResumeUploadErrorEnum.PROFILE_REQUIRED })
    .trim()
    .min(1, ResumeUploadErrorEnum.PROFILE_REQUIRED)
    .max(PROFILE_MAX_LENGTH, ResumeUploadErrorEnum.PROFILE_TOO_LONG)
});

/**
 * The checked form, or the reasons it is wrong — one per field. The same check runs in the browser before sending and
 * in the Server Action before the API is called
 *
 * @param {unknown} file
 * @param {unknown} profile
 *
 * @returns {{ file: File, profile: string } | ResumeUploadErrorEnum[]}
 */
export function validateResumeForm(file: unknown, profile: unknown): { file: File; profile: string } | ResumeUploadErrorEnum[] {
  const parsed = resumeFormSchema.safeParse({ file, profile });

  if (parsed.success) {
    return parsed.data;
  }

  const fields = new Map<PropertyKey, ResumeUploadErrorEnum>();

  for (const issue of parsed.error.issues) {
    const code = ERROR_CODES.has(issue.message) ? (issue.message as ResumeUploadErrorEnum) : ResumeUploadErrorEnum.FILE_INVALID;

    if (!fields.has(issue.path[0] ?? '')) {
      fields.set(issue.path[0] ?? '', code);
    }
  }

  return [...fields.values()];
}
