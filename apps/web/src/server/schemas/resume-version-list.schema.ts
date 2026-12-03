import { z } from 'zod';

import type { IResumeVersion } from '@job-agent/shared';

/**
 * Answer of `GET /api/resumes`
 */
export const resumeVersionListSchema = z.array(
  z
    .object({
      resume_id: z.number().int(),
      profile: z.string(),
      file_name: z.string(),
      uploaded_at: z.string(),
      is_current: z.boolean(),
      experience_years: z.number().nullable(),
      model: z.string(),
      has_contacts: z.boolean(),
      is_viewed: z.boolean()
    })
    .transform(version => ({
      resumeId: version.resume_id,
      profile: version.profile,
      fileName: version.file_name,
      uploadedAt: version.uploaded_at,
      isCurrent: version.is_current,
      experienceYears: version.experience_years,
      model: version.model,
      hasContacts: version.has_contacts,
      isViewed: version.is_viewed
    })) satisfies z.ZodType<unknown, IResumeVersion>
);

/**
 * Validated answer of `GET /api/resumes`
 */
export type ResumeVersionListType = z.infer<typeof resumeVersionListSchema>;
