import { z } from 'zod';

import { ResumeSortEnum, SortOrderEnum } from '@job-agent/shared';

/**
 * Order of the resume versions as the address carries it: the latest uploaded first; a wrong value falls back to its
 * default
 */
export const resumeSearchSchema = z.object({
  sort: z.enum(ResumeSortEnum).default(ResumeSortEnum.UPLOADED_AT).catch(ResumeSortEnum.UPLOADED_AT),
  order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC).catch(SortOrderEnum.DESC)
});

/**
 * Order of the resume versions
 */
export type ResumeSearchType = z.output<typeof resumeSearchSchema>;
