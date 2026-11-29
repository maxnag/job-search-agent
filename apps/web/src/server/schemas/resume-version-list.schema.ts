import { z } from 'zod';

import type { IResumeVersion } from '@job-agent/shared';

/**
 * Answer of `GET /api/resumes`
 */
export const resumeVersionListSchema = z.array(
  z.object({
    resumeId: z.number().int(),
    profile: z.string(),
    fileName: z.string(),
    uploadedAt: z.string(),
    isCurrent: z.boolean(),
    experienceYears: z.number().nullable(),
    model: z.string(),
    hasContacts: z.boolean()
  }) satisfies z.ZodType<IResumeVersion>
);

/**
 * Validated answer of `GET /api/resumes`
 */
export type ResumeVersionListType = z.infer<typeof resumeVersionListSchema>;
