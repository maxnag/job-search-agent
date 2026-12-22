import { z } from 'zod';

/**
 * A row of the Workable job list: a job in one of its locations — a job open in several is repeated under the same
 * `shortcode`. `countryCode` is ISO 3166-1 alpha-2; `telecommuting` tells a remote job, not an office from a hybrid
 * one; the description comes with `details=true`
 */
export const workableJobSchema = z.object({
  title: z.string().min(1),
  shortcode: z.string().min(1),
  department: z.string().nullish(),
  employment_type: z.string().nullish(),
  telecommuting: z.boolean().nullish(),
  locations: z
    .array(
      z.object({
        country: z.string().nullish(),
        countryCode: z.string().nullish(),
        region: z.string().nullish(),
        city: z.string().nullish(),
        hidden: z.boolean().nullish()
      })
    )
    .nullish(),
  description: z.string().nullish()
});

/**
 * A validated row of the Workable job list
 */
export type WorkableJobType = z.infer<typeof workableJobSchema>;
