import { z } from 'zod';

import { RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

/**
 * The reading of a duplicate as `listing_links` stores it
 */
export const listingReadingSchema = z.object({
  title: z.string().min(1),
  company: z.string().min(1),
  country: z.string().nullable(),
  city: z.string().nullable(),
  work_mode: z.enum(WorkModeEnum).nullable(),
  role_family: z.enum(RoleFamilyEnum).nullable(),
  level: z.enum(SeniorityLevelEnum).nullable()
});

/**
 * Validated stored reading of a duplicate
 */
export type ListingReadingRowType = z.infer<typeof listingReadingSchema>;
