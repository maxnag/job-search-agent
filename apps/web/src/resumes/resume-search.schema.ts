import { z } from 'zod';

import { ResumeSortEnum } from '@job-agent/shared';

import { enumOr, sortOrder } from '@/search/search-fields.schema';

/**
 * Order of the resume versions as the address carries it: the latest uploaded first; a wrong value falls back to its
 * default
 */
export const resumeSearchSchema = z.object({
  sort: enumOr(ResumeSortEnum, ResumeSortEnum.UPLOADED_AT),
  order: sortOrder()
});

/**
 * Order of the resume versions
 */
export type ResumeSearchType = z.output<typeof resumeSearchSchema>;
