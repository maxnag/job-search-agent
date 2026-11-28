import { z } from 'zod';

/**
 * Longest profile name
 *
 * @type {number}
 */
const PROFILE_MAX_LENGTH = 100;

/**
 * Fields of `POST /api/resumes` besides the file: the profile the resume belongs to, created on its first upload
 */
export const resumeUploadBodySchema = z.object({
  profile: z.string().trim().min(1).max(PROFILE_MAX_LENGTH)
});

/**
 * Parsed fields of `POST /api/resumes`
 */
export type ResumeUploadBodyType = z.output<typeof resumeUploadBodySchema>;
