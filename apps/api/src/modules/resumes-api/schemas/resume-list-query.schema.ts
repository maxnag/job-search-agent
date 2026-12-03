import { z } from 'zod';

import { ResumeSortEnum, SortOrderEnum } from '@job-agent/shared';

/**
 * Query of `GET /api/resumes`
 */
export const resumeListQuerySchema = z.object({
  sort: z.enum(ResumeSortEnum).default(ResumeSortEnum.UPLOADED_AT),
  order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC)
});

/**
 * Parsed query of `GET /api/resumes`
 */
export type ResumeListQueryType = z.output<typeof resumeListQuerySchema>;
