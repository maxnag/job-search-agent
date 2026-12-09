import { Injectable, NotFoundException } from '@nestjs/common';

import {
  type IVacancyActionAnswer,
  type IVacancyApply,
  type IVacancyCard,
  type IVacancyCardApplication,
  type IVacancyCardExtraction,
  type IVacancyFilterOptions,
  type IVacancyListPage,
  VacancyMatchVerdictEnum
} from '@job-agent/shared';

import { applyURL } from '../../applications/helpers/apply-url.helper.js';
import { toSimilarApplication } from '../../applications/helpers/similar-application.helper.js';
import { suggestChannel } from '../../applications/helpers/suggest-channel.helper.js';
import { ApplicationRepository } from '../../applications/repositories/application.repository.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { ApplyFormService } from '../../apply-form/services/apply-form.service.js';
import { JobsDBRepository } from '../../jobs-db/repositories/jobs-db.repository.js';
import { readVacancyData } from '../../matching/helpers/vacancy-data.helper.js';
import { VacancyActionService } from '../../notify/services/vacancy-action.service.js';
import { VacancyReportRepository } from '../../report/repositories/vacancy-report.repository.js';
import { readResumeContacts } from '../../resume/helpers/resume-contacts.helper.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { VacanciesAPIErrorCodeEnum } from '../enums/vacancies-a-p-i-error-code.enum.js';
import { VacancyFilterOptionsRepository } from '../repositories/vacancy-filter-options.repository.js';
import type { VacancyActionBodyType } from '../schemas/vacancy-action-body.schema.js';
import type { VacancyListQueryType } from '../schemas/vacancy-list-query.schema.js';

/**
 * What the web UI reads and writes about the vacancies: the list, the values of its filters, the card, the choices
 */
@Injectable()
export class VacanciesAPIService {
  /**
   * @param {VacancyActionService} vacancyActionService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {ApplyFormService} applyFormService
   * @param {ApplicationService} applicationService
   * @param {ApplicationRepository} applicationRepository
   * @param {VacancyReportRepository} vacancyReportRepository
   * @param {JobsDBRepository} jobsDBRepository
   * @param {VacancyFilterOptionsRepository} vacancyFilterOptionsRepository
   */
  constructor(
    private readonly vacancyActionService: VacancyActionService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly applyFormService: ApplyFormService,
    private readonly applicationService: ApplicationService,
    private readonly applicationRepository: ApplicationRepository,
    private readonly vacancyReportRepository: VacancyReportRepository,
    private readonly jobsDBRepository: JobsDBRepository,
    private readonly vacancyFilterOptionsRepository: VacancyFilterOptionsRepository
  ) {}

  /**
   * One page of the vacancies the query selects
   *
   * @param {VacancyListQueryType} query
   *
   * @returns {Promise<IVacancyListPage>}
   */
  async findAll(query: VacancyListQueryType): Promise<IVacancyListPage> {
    const { page, pageSize, sort, order, stage, verdict, sourceId, country, level, lastAction, q, ...filter } = query;
    const report = await this.vacancyReportRepository.findPage(
      {
        ...filter,
        stages: stage,
        verdicts: verdict,
        sourceIds: sourceId,
        countries: country,
        levels: level,
        lastActions: lastAction,
        query: q
      },
      { page, pageSize, sort, order }
    );
    const matches = Map.groupBy(report.matches, match => match.vacancyId);

    return {
      total: report.total,
      page,
      page_size: pageSize,
      vacancies: report.vacancies.map(vacancy => ({
        vacancy_id: vacancy.vacancyId,
        title: vacancy.title,
        company: vacancy.company,
        company_key: vacancy.companyKey,
        city: vacancy.city,
        country: vacancy.country,
        work_mode: vacancy.workMode,
        level: vacancy.level,
        stage: vacancy.stage,
        skip_reason: vacancy.skipReason,
        source: vacancy.sourceName,
        first_seen_at: vacancy.firstSeenAt.toISOString(),
        last_action: vacancy.lastAction,
        is_viewed: vacancy.isViewed,
        verdicts: (matches.get(vacancy.vacancyId) ?? []).map(match => ({
          profile: match.profileName,
          verdict: match.verdict,
          findings: match.reasons.filter(reason => reason.effect !== VacancyMatchVerdictEnum.FIT).map(reason => reason.message)
        }))
      }))
    };
  }

  /**
   * The values the filters of the list offer
   *
   * @returns {Promise<IVacancyFilterOptions>}
   */
  async findFilterOptions(): Promise<IVacancyFilterOptions> {
    const { sources, countries, cities } = await this.vacancyFilterOptionsRepository.findAll();

    return { sources: sources.map(source => ({ source_id: source.sourceId, name: source.name })), countries, cities };
  }

  /**
   * A vacancy with its extraction, verdicts, the owner's choices, its application, the applications to other vacancies
   * that may be the same position and what is needed to apply
   *
   * @param {number} vacancyId
   *
   * @throws {NotFoundException} `VACANCY_NOT_FOUND` if there is no such vacancy
   *
   * @returns {Promise<IVacancyCard>}
   */
  async findOne(vacancyId: number): Promise<IVacancyCard> {
    const [vacancy, matches, actions, application, similar, apply, autofill] = await Promise.all([
      this.jobsDBRepository.findVacancy(vacancyId),
      this.jobsDBRepository.findVacancyMatches(vacancyId),
      this.jobsDBRepository.findVacancyActions(vacancyId),
      this.application(vacancyId),
      this.applicationService.findSimilar(vacancyId),
      this.applyProfiles(vacancyId),
      this.applyFormService.findAutofill(vacancyId)
    ]);

    if (!vacancy) {
      throw this.notFound(vacancyId);
    }

    return {
      vacancy_id: vacancy.vacancyId,
      title: vacancy.title,
      company: vacancy.company,
      company_key: vacancy.companyKey,
      city: vacancy.city,
      country: vacancy.country,
      work_mode: vacancy.workMode,
      level: vacancy.level,
      stage: vacancy.stage,
      skip_reason: vacancy.skipReason,
      source: vacancy.sourceName,
      url: vacancy.url,
      text_url: vacancy.textURL,
      first_seen_at: vacancy.firstSeenAt.toISOString(),
      last_seen_at: vacancy.lastSeenAt.toISOString(),
      closed_at: vacancy.closedAt?.toISOString() ?? null,
      is_viewed: vacancy.isViewed,
      extraction: this.extraction(vacancy.data),
      matches: matches.map(match => ({
        profile: match.profileName,
        verdict: match.verdict,
        findings: match.reasons.map(reason => ({ rule: reason.rule, effect: reason.effect, message: reason.message })),
        notified_at: match.notifiedAt?.toISOString() ?? null
      })),
      actions: actions.map(action => ({ kind: action.kind, at: action.at.toISOString() })),
      application,
      similar_applications: similar.map(toSimilarApplication),
      apply: {
        url: applyURL(vacancy.url, vacancy.textURL),
        channel: suggestChannel(applyURL(vacancy.url, vacancy.textURL)),
        profiles: apply,
        autofill
      }
    };
  }

  /**
   * Store the owner's choice about a vacancy and queue it to be shown under its Telegram messages; `applied` opens its
   * application with the channel and the profile given
   *
   * @param {number} vacancyId
   * @param {VacancyActionBodyType} body
   *
   * @throws {NotFoundException} `VACANCY_NOT_FOUND` if there is no such vacancy
   *
   * @returns {Promise<IVacancyActionAnswer>}
   */
  async recordAction(vacancyId: number, body: VacancyActionBodyType): Promise<IVacancyActionAnswer> {
    const { kind, channel, profileId } = body;
    const vacancy = await this.jobsDBRepository.findVacancy(vacancyId);

    if (!vacancy) {
      throw this.notFound(vacancyId);
    }

    const recorded = await this.vacancyActionService.record(vacancyId, kind, { channel, profileId });

    if (recorded) {
      await this.pipelineEventsService.vacancyActionRecorded(vacancyId);
    }

    const application = await this.applicationRepository.findByVacancy(vacancyId);

    return { kind, recorded, application_id: application?.applicationId ?? null };
  }

  /**
   * The application of a vacancy, in short
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IVacancyCardApplication | null>}
   */
  private async application(vacancyId: number): Promise<IVacancyCardApplication | null> {
    const row = await this.applicationRepository.findByVacancy(vacancyId);

    if (!row) {
      return null;
    }

    return { application_id: row.applicationId, status: row.status, channel: row.channel, applied_at: row.appliedAt.toISOString() };
  }

  /**
   * The profiles whose current resume fits the vacancy, with the contacts to apply with, best first
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IVacancyApply['profiles']>}
   */
  private async applyProfiles(vacancyId: number): Promise<IVacancyApply['profiles']> {
    const resumes = await this.applicationRepository.findFittingResumes(vacancyId);

    return resumes.map(resume => ({
      profile_id: resume.profileId,
      profile: resume.profile,
      verdict: resume.verdict,
      resume_id: resume.resumeId,
      file_name: resume.fileName,
      contacts: readResumeContacts(resume.data)
    }));
  }

  /**
   * The fields of the extraction the card shows; none before the extraction ran
   *
   * @param {Record<string, unknown> | null} data
   *
   * @returns {IVacancyCardExtraction | null}
   */
  private extraction(data: Record<string, unknown> | null): IVacancyCardExtraction | null {
    const vacancy = readVacancyData(data);

    if (!vacancy) {
      return null;
    }

    return {
      summary: vacancy.summary,
      programming_languages: [
        ...vacancy.requiredLanguages.map(language => ({ name: language.name, required: true })),
        ...vacancy.preferredLanguages.map(language => ({ name: language.name, required: false }))
      ],
      frameworks: vacancy.frameworks.map(framework => framework.name),
      years_required: vacancy.yearsRequired,
      hebrew: vacancy.hebrew
    };
  }

  /**
   * The answer for a vacancy that does not exist
   *
   * @param {number} vacancyId
   *
   * @returns {NotFoundException}
   */
  private notFound(vacancyId: number): NotFoundException {
    return new NotFoundException({ code: VacanciesAPIErrorCodeEnum.VACANCY_NOT_FOUND, message: `There is no vacancy ${vacancyId}` });
  }
}
