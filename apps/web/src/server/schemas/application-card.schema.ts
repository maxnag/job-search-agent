import { z } from 'zod';

import {
  ApplicationChannelEnum,
  ApplicationEventSourceEnum,
  ApplicationStatusEnum,
  type IApplicationCard,
  VacancyStageEnum
} from '@job-agent/shared';

/**
 * Answer of `GET /api/applications/:id` and of the writes to an application — the application with its history
 */
export const applicationCardSchema = z
  .object({
    application_id: z.number().int(),
    status: z.enum(ApplicationStatusEnum),
    channel: z.enum(ApplicationChannelEnum).nullable(),
    applied_at: z.string(),
    status_at: z.string(),
    is_viewed: z.boolean(),
    vacancy: z
      .object({
        vacancy_id: z.number().int(),
        title: z.string(),
        company: z.string(),
        company_key: z.string(),
        city: z.string().nullable(),
        country: z.string().nullable(),
        stage: z.enum(VacancyStageEnum),
        apply_url: z.string()
      })
      .transform(({ vacancy_id, company_key, apply_url, ...vacancy }) => ({
        ...vacancy,
        vacancyId: vacancy_id,
        companyKey: company_key,
        applyURL: apply_url
      })),
    resume: z
      .object({
        resume_id: z.number().int(),
        profile: z.string(),
        file_name: z.string()
      })
      .transform(resume => ({ resumeId: resume.resume_id, profile: resume.profile, fileName: resume.file_name }))
      .nullable(),
    events: z.array(
      z
        .object({
          application_event_id: z.number().int(),
          status: z.enum(ApplicationStatusEnum),
          at: z.string(),
          note: z.string().nullable(),
          source: z.enum(ApplicationEventSourceEnum),
          job_mail_message_id: z.number().int().nullable()
        })
        .transform(({ application_event_id, job_mail_message_id, ...event }) => ({
          ...event,
          applicationEventId: application_event_id,
          jobMailMessageId: job_mail_message_id
        }))
    )
  })
  .transform(({ application_id, applied_at, status_at, is_viewed, ...card }) => ({
    ...card,
    applicationId: application_id,
    appliedAt: applied_at,
    statusAt: status_at,
    isViewed: is_viewed
  })) satisfies z.ZodType<unknown, IApplicationCard>;

/**
 * Validated application with its history
 */
export type ApplicationCardType = z.infer<typeof applicationCardSchema>;
