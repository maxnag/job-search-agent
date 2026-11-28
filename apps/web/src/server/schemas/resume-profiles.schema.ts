import { z } from 'zod';

/**
 * Answer of `GET /api/resumes/profiles` — the names of the profiles
 */
export const resumeProfilesSchema = z.array(z.string());

/**
 * Validated answer of `GET /api/resumes/profiles`
 */
export type ResumeProfilesType = z.infer<typeof resumeProfilesSchema>;
