import { z } from 'zod';

import type { IResumeContacts } from '@job-agent/shared';

/**
 * Contacts of a resume version, as the API answers them
 */
export const resumeContactsSchema = z.object({
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  city: z.string().nullable(),
  linkedin: z.string().nullable(),
  github: z.string().nullable(),
  links: z.array(z.string())
}) satisfies z.ZodType<IResumeContacts>;

/**
 * Validated contacts of a resume version
 */
export type ResumeContactsType = z.infer<typeof resumeContactsSchema>;
