import { z } from 'zod';

import { LanguageLevelEnum, SkillKindEnum } from '@job-agent/shared';

/**
 * A skill as the resume names it, with its kind
 *
 * @returns {z.ZodObject}
 */
function namedSkill() {
  return z.object({
    name: z.string().min(1),
    kind: z.enum(SkillKindEnum)
  });
}

/**
 * A date of a job as the code counts years from it: `YYYY` or `YYYY-MM`. An answer in any other shape is refused —
 * an unread date would silently drop the job from the years or stretch it to today
 *
 * @returns {z.ZodString}
 */
function periodDate(): z.ZodString {
  return z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/);
}

/**
 * What the LLM extracts from a resume — names and dates only; years are counted by code. `is_resume` comes first: the
 * LLM tells whether the document is a resume at all before it reads it as one. `name` and `city` are the person's, as
 * the header of the resume gives them
 */
export const resumeExtractionSchema = z.object({
  is_resume: z.boolean(),
  name: z.string().trim().min(1).nullable(),
  city: z.string().trim().min(1).nullable(),
  positions: z.array(
    z.object({
      title: z.string().min(1),
      company: z.string().nullable(),
      start: periodDate().nullable(),
      end: periodDate().nullable(),
      skills: z.array(namedSkill())
    })
  ),
  claimed_skills: z.array(namedSkill()),
  languages: z.array(
    z.object({
      name: z.string().min(1),
      code: z.string().length(2),
      level: z.enum(LanguageLevelEnum)
    })
  )
});

/**
 * Validated extraction of a resume
 */
export type ResumeExtractionType = z.infer<typeof resumeExtractionSchema>;
