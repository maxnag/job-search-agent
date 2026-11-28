import { z } from 'zod';

import {
  type IResumeUploadAnswer,
  LanguageLevelEnum,
  ResumeImportStatusEnum,
  SkillKindEnum,
  VacancyMatchVerdictEnum
} from '@job-agent/shared';

/**
 * Answer of `POST /api/resumes`
 */
export const resumeUploadAnswerSchema = z.object({
  status: z.enum(ResumeImportStatusEnum),
  profile: z.string(),
  resumeId: z.number().int(),
  summary: z
    .object({
      experienceYears: z.number().nullable(),
      skills: z.array(z.object({ kind: z.enum(SkillKindEnum), count: z.number().int() })),
      languages: z.array(z.object({ code: z.string(), level: z.enum(LanguageLevelEnum) }))
    })
    .nullable(),
  verdicts: z.object({
    [VacancyMatchVerdictEnum.FIT]: z.number().int(),
    [VacancyMatchVerdictEnum.ALMOST]: z.number().int(),
    [VacancyMatchVerdictEnum.NO_FIT]: z.number().int()
  }),
  notifiable: z.number().int()
}) satisfies z.ZodType<IResumeUploadAnswer>;

/**
 * Validated answer of `POST /api/resumes`
 */
export type ResumeUploadAnswerType = z.infer<typeof resumeUploadAnswerSchema>;
