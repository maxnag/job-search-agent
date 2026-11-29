import { z } from 'zod';

import type { IResumeContacts } from '@job-agent/shared';

/**
 * Contacts as a resume version stores them in `resume_data.contacts`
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
 * Contacts of a resume version
 */
export type ResumeContactsType = z.infer<typeof resumeContactsSchema>;
