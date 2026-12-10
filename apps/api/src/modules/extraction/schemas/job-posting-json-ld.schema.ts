import { z } from 'zod';

/**
 * A text or a list of texts, as schema.org allows for most properties
 */
const TEXTS = z.union([z.string(), z.array(z.string())]);

/**
 * A place of schema.org: its address is a text or a postal address — its locality a text or a list of them (boards
 * list several cities in one), its country a text or a named thing
 */
const PLACE = z.object({
  address: z
    .union([
      z.string(),
      z.object({
        addressLocality: TEXTS.optional().catch(undefined),
        addressRegion: z.string().optional().catch(undefined),
        addressCountry: z
          .union([z.string(), z.object({ name: z.string() })])
          .optional()
          .catch(undefined)
      })
    ])
    .optional()
    .catch(undefined)
});

/**
 * The `JobPosting` of schema.org a page carries as JSON-LD — only the fields the extraction reads; a field of another
 * shape is dropped, a posting without a title is not one
 */
export const jobPostingJSONLDSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().optional().catch(undefined),
  hiringOrganization: z.object({ name: z.string() }).optional().catch(undefined),
  jobLocation: z
    .union([PLACE, z.array(PLACE)])
    .optional()
    .catch(undefined),
  employmentType: TEXTS.optional().catch(undefined)
});

/**
 * The `JobPosting` of a page
 */
export type JobPostingJSONLDType = z.infer<typeof jobPostingJSONLDSchema>;
