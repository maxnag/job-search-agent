import { z } from 'zod';

import {
  ATSKindEnum,
  ApplicationChannelEnum,
  ApplicationStatusEnum,
  HebrewRequirementEnum,
  type IVacancyCard,
  SeniorityLevelEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { resumeContactsSchema } from './resume-contacts.schema';

/**
 * Answer of `GET /api/vacancies/:id` — a vacancy with everything known about it
 */
export const vacancyCardSchema = z
  .object({
    vacancy_id: z.number().int(),
    title: z.string(),
    company: z.string(),
    company_key: z.string(),
    city: z.string().nullable(),
    country: z.string().nullable(),
    work_mode: z.enum(WorkModeEnum).nullable(),
    level: z.enum(SeniorityLevelEnum).nullable(),
    stage: z.enum(VacancyStageEnum),
    skip_reason: z.string().nullable(),
    source: z.string(),
    url: z.string(),
    text_url: z.string().nullable(),
    first_seen_at: z.string(),
    last_seen_at: z.string(),
    closed_at: z.string().nullable(),
    is_viewed: z.boolean(),
    extraction: z
      .object({
        summary: z.string(),
        programming_languages: z.array(z.object({ name: z.string(), required: z.boolean() })),
        frameworks: z.array(z.string()),
        years_required: z.number().nullable(),
        hebrew: z.enum(HebrewRequirementEnum)
      })
      .transform(({ programming_languages, years_required, ...extraction }) => ({
        ...extraction,
        programmingLanguages: programming_languages,
        yearsRequired: years_required
      }))
      .nullable(),
    matches: z.array(
      z
        .object({
          profile: z.string(),
          verdict: z.enum(VacancyMatchVerdictEnum),
          findings: z.array(z.object({ rule: z.string(), effect: z.enum(VacancyMatchVerdictEnum), message: z.string() })),
          notified_at: z.string().nullable()
        })
        .transform(({ notified_at, ...match }) => ({ ...match, notifiedAt: notified_at }))
    ),
    actions: z.array(z.object({ kind: z.enum(VacancyActionKindEnum), at: z.string() })),
    application: z
      .object({
        application_id: z.number().int(),
        status: z.enum(ApplicationStatusEnum),
        channel: z.enum(ApplicationChannelEnum).nullable(),
        applied_at: z.string()
      })
      .transform(({ application_id, applied_at, ...application }) => ({
        ...application,
        applicationId: application_id,
        appliedAt: applied_at
      }))
      .nullable(),
    similar_applications: z.array(
      z
        .object({
          application_id: z.number().int(),
          vacancy_id: z.number().int(),
          title: z.string(),
          company: z.string(),
          url: z.string(),
          applied_at: z.string(),
          status: z.enum(ApplicationStatusEnum)
        })
        .transform(({ application_id, vacancy_id, applied_at, ...application }) => ({
          ...application,
          applicationId: application_id,
          vacancyId: vacancy_id,
          appliedAt: applied_at
        }))
    ),
    apply: z.object({
      url: z.string(),
      channel: z.enum(ApplicationChannelEnum),
      profiles: z.array(
        z
          .object({
            profile_id: z.number().int(),
            profile: z.string(),
            verdict: z.enum(VacancyMatchVerdictEnum),
            resume_id: z.number().int(),
            file_name: z.string(),
            contacts: resumeContactsSchema.nullable()
          })
          .transform(({ profile_id, resume_id, file_name, ...profile }) => ({
            ...profile,
            profileId: profile_id,
            resumeId: resume_id,
            fileName: file_name
          }))
      ),
      autofill: z.object({ ats: z.enum(ATSKindEnum).nullable() }).nullable()
    })
  })
  .transform(
    ({
      vacancy_id,
      company_key,
      work_mode,
      skip_reason,
      text_url,
      first_seen_at,
      last_seen_at,
      closed_at,
      is_viewed,
      similar_applications,
      ...card
    }) => ({
      ...card,
      similarApplications: similar_applications,
      vacancyId: vacancy_id,
      companyKey: company_key,
      workMode: work_mode,
      skipReason: skip_reason,
      textURL: text_url,
      firstSeenAt: first_seen_at,
      lastSeenAt: last_seen_at,
      closedAt: closed_at,
      isViewed: is_viewed
    })
  ) satisfies z.ZodType<unknown, IVacancyCard>;

/**
 * Validated answer of `GET /api/vacancies/:id`
 */
export type VacancyCardType = z.infer<typeof vacancyCardSchema>;
