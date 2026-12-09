import { Injectable } from '@nestjs/common';
import { type SQL, and, asc, desc, eq, gte, ilike, inArray, isNull, ne, notExists, or, sql } from 'drizzle-orm';

import {
  type DatabaseExecutor,
  applicationEvents,
  applications,
  profiles,
  resumes,
  vacancies,
  vacancyMatches,
  viewedRecords
} from '@job-agent/db';
import {
  type ApplicationChannelEnum,
  ApplicationEventSourceEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  SortOrderEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  ViewedKindEnum
} from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import { companyKey } from '../../report/helpers/company-key.helper.js';
import { vacancyIdOfQuery } from '../../vacancies/helpers/vacancy-id-query.helper.js';
import { isViewed, viewedJoin } from '../../viewed-api/helpers/viewed-record.helper.js';
import type { IApplicationEventCreate } from '../interfaces/application-event-create.interface.js';
import type { IApplicationEventRow } from '../interfaces/application-event-row.interface.js';
import type {
  IApplicationFilter,
  IApplicationPage,
  IApplicationPageRequest,
  IApplicationRow
} from '../interfaces/application-filter.interface.js';
import type { IApplicationCreate, IApplicationOpened } from '../interfaces/application-open.interface.js';
import type { IApplicationResumeRow, IFittingResume } from '../interfaces/application-resume.interface.js';
import type { IApplicationTarget, ISimilarApplicationRow } from '../interfaces/similar-application.interface.js';

/**
 * Characters `LIKE` reads as wildcards or as its escape
 *
 * @type {RegExp}
 */
const LIKE_SPECIAL = /[\\%_]/g;

/**
 * Verdicts a resume can go with an application under
 *
 * @type {readonly VacancyMatchVerdictEnum[]}
 */
const FITTING_VERDICTS: readonly VacancyMatchVerdictEnum[] = [VacancyMatchVerdictEnum.FIT, VacancyMatchVerdictEnum.ALMOST];

/**
 * Columns of an application row with its vacancy
 *
 * @type {object}
 */
const ROW_COLUMNS = {
  applicationId: applications.application_id,
  vacancyId: vacancies.vacancy_id,
  title: vacancies.vacancy_title,
  company: vacancies.vacancy_company,
  companyKey: companyKey(),
  city: vacancies.vacancy_city,
  country: vacancies.vacancy_country,
  stage: vacancies.vacancy_stage,
  url: vacancies.vacancy_url,
  textURL: vacancies.vacancy_text_url,
  status: applications.application_status,
  channel: applications.application_channel,
  appliedAt: applications.application_applied_at,
  statusAt: applications.application_status_at,
  resumeId: applications.resume_id,
  isViewed: isViewed()
};

/**
 * Data access of the applications: one per vacancy, with the history of its statuses
 */
@Injectable()
export class ApplicationRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The profiles whose current resume fits or almost fits a vacancy, `fit` first, then the latest uploaded
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IFittingResume[]>}
   */
  async findFittingResumes(vacancyId: number): Promise<IFittingResume[]> {
    return this.databaseService.db
      .select({
        profileId: profiles.profile_id,
        profile: profiles.profile_name,
        verdict: vacancyMatches.vacancy_match_verdict,
        resumeId: resumes.resume_id,
        fileName: resumes.resume_file_name,
        data: resumes.resume_data
      })
      .from(vacancyMatches)
      .innerJoin(resumes, and(eq(resumes.resume_id, vacancyMatches.resume_id), sql`${resumes.resume_is_current}`))
      .innerJoin(profiles, eq(profiles.profile_id, resumes.profile_id))
      .where(and(eq(vacancyMatches.vacancy_id, vacancyId), inArray(vacancyMatches.vacancy_match_verdict, [...FITTING_VERDICTS])))
      .orderBy(
        sql`case when ${vacancyMatches.vacancy_match_verdict} = ${VacancyMatchVerdictEnum.FIT} then 0 else 1 end`,
        desc(resumes.dt_create),
        desc(resumes.resume_id)
      );
  }

  /**
   * The current resume version of a profile
   *
   * @param {number} profileId
   *
   * @returns {Promise<number | undefined>}
   */
  async findCurrentResumeId(profileId: number): Promise<number | undefined> {
    const [row] = await this.databaseService.db
      .select({ resumeId: resumes.resume_id })
      .from(resumes)
      .where(and(eq(resumes.profile_id, profileId), sql`${resumes.resume_is_current}`))
      .limit(1);

    return row?.resumeId;
  }

  /**
   * Open the application of a vacancy with its first status `applied`; a vacancy that has one keeps it as it is
   *
   * @param {IApplicationCreate} application
   *
   * @throws {Error} `APPLICATION_NOT_FOUND` if the application that blocked the insert was deleted meanwhile
   *
   * @returns {Promise<IApplicationOpened>}
   */
  async create(application: IApplicationCreate): Promise<IApplicationOpened> {
    return this.databaseService.db.transaction(async tx => {
      const [inserted] = await tx
        .insert(applications)
        .values({
          vacancy_id: application.vacancyId,
          resume_id: application.resumeId,
          application_channel: application.channel,
          application_status: ApplicationStatusEnum.APPLIED,
          application_applied_at: sql`now()`,
          application_status_at: application.today
        })
        .onConflictDoNothing({ target: applications.vacancy_id })
        .returning({ applicationId: applications.application_id });

      if (inserted) {
        await tx.insert(applicationEvents).values({
          application_id: inserted.applicationId,
          application_event_status: ApplicationStatusEnum.APPLIED,
          application_event_at: application.today
        });

        return { applicationId: inserted.applicationId, created: true };
      }

      const [existing] = await tx
        .select({ applicationId: applications.application_id })
        .from(applications)
        .where(eq(applications.vacancy_id, application.vacancyId))
        .limit(1);

      if (!existing) {
        throw new Error(`APPLICATION_NOT_FOUND: the application of vacancy ${application.vacancyId} is gone`);
      }

      return { applicationId: existing.applicationId, created: false };
    });
  }

  /**
   * The application of a vacancy
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IApplicationRow | undefined>}
   */
  async findByVacancy(vacancyId: number): Promise<IApplicationRow | undefined> {
    const [row] = await this.select().where(eq(applications.vacancy_id, vacancyId)).limit(1);

    return row;
  }

  /**
   * An application by its id
   *
   * @param {number} applicationId
   *
   * @returns {Promise<IApplicationRow | undefined>}
   */
  async findOne(applicationId: number): Promise<IApplicationRow | undefined> {
    const [row] = await this.select().where(eq(applications.application_id, applicationId)).limit(1);

    return row;
  }

  /**
   * The title, the company and the country of a vacancy
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IApplicationTarget | undefined>}
   */
  async findTarget(vacancyId: number): Promise<IApplicationTarget | undefined> {
    const [row] = await this.databaseService.db
      .select({ title: vacancies.vacancy_title, company: vacancies.vacancy_company, country: vacancies.vacancy_country })
      .from(vacancies)
      .where(eq(vacancies.vacancy_id, vacancyId))
      .limit(1);

    return row;
  }

  /**
   * The applications to the vacancies of a country, but one vacancy, the latest sent first
   *
   * @param {string} country
   * @param {number} exceptVacancyId
   *
   * @returns {Promise<ISimilarApplicationRow[]>}
   */
  async findInCountry(country: string, exceptVacancyId: number): Promise<ISimilarApplicationRow[]> {
    return this.databaseService.db
      .select({
        applicationId: applications.application_id,
        vacancyId: vacancies.vacancy_id,
        title: vacancies.vacancy_title,
        company: vacancies.vacancy_company,
        url: vacancies.vacancy_url,
        appliedAt: applications.application_applied_at,
        status: applications.application_status
      })
      .from(applications)
      .innerJoin(vacancies, eq(vacancies.vacancy_id, applications.vacancy_id))
      .where(and(eq(vacancies.vacancy_country, country), ne(vacancies.vacancy_id, exceptVacancyId)))
      .orderBy(desc(applications.application_applied_at), desc(applications.application_id));
  }

  /**
   * One page of the applications the filter selects, in the order asked for, with the number of all of them
   *
   * @param {IApplicationFilter} filter
   * @param {IApplicationPageRequest} request
   *
   * @returns {Promise<IApplicationPage>}
   */
  async findPage(filter: IApplicationFilter, request: IApplicationPageRequest): Promise<IApplicationPage> {
    const direction = request.order === SortOrderEnum.ASC ? asc : desc;
    const rows = await this.databaseService.db
      .select({ ...ROW_COLUMNS, total: sql<number>`count(*) over ()`.mapWith(Number) })
      .from(applications)
      .innerJoin(vacancies, eq(vacancies.vacancy_id, applications.vacancy_id))
      .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.APPLICATION, applications.application_id))
      .where(and(...this.conditions(filter)))
      .orderBy(direction(this.sortExpression(request.sort)), direction(applications.application_id))
      .limit(request.pageSize)
      .offset((request.page - 1) * request.pageSize);

    return { total: rows[0]?.total ?? 0, applications: rows.map(({ total: _total, ...row }) => row) };
  }

  /**
   * The history of an application, oldest first
   *
   * @param {number} applicationId
   *
   * @returns {Promise<IApplicationEventRow[]>}
   */
  async findEvents(applicationId: number): Promise<IApplicationEventRow[]> {
    return this.databaseService.db
      .select({
        applicationEventId: applicationEvents.application_event_id,
        status: applicationEvents.application_event_status,
        at: applicationEvents.application_event_at,
        note: applicationEvents.application_event_note,
        source: applicationEvents.application_event_source,
        jobMailMessageId: applicationEvents.job_mail_message_id
      })
      .from(applicationEvents)
      .where(eq(applicationEvents.application_id, applicationId))
      .orderBy(asc(applicationEvents.application_event_at), asc(applicationEvents.application_event_id));
  }

  /**
   * The resume version with its profile
   *
   * @param {number} resumeId
   *
   * @returns {Promise<IApplicationResumeRow | undefined>}
   */
  async findResume(resumeId: number): Promise<IApplicationResumeRow | undefined> {
    const [row] = await this.databaseService.db
      .select({ resumeId: resumes.resume_id, profile: profiles.profile_name, fileName: resumes.resume_file_name })
      .from(resumes)
      .innerJoin(profiles, eq(profiles.profile_id, resumes.profile_id))
      .where(eq(resumes.resume_id, resumeId))
      .limit(1);

    return row;
  }

  /**
   * Write into the history of each application of these vacancies that they closed — once per application, on the
   * given day, with the status the application has, which it keeps. A vacancy that is not closed is left alone
   *
   * @param {readonly number[]} vacancyIds
   * @param {string} day
   *
   * @returns {Promise<number[]>} The applications that got the event
   */
  async createVacancyClosedEvents(vacancyIds: readonly number[], day: string): Promise<number[]> {
    if (vacancyIds.length === 0) {
      return [];
    }

    return this.databaseService.db.transaction(async tx => {
      const closed = await tx
        .select({ applicationId: applications.application_id, status: applications.application_status })
        .from(applications)
        .innerJoin(vacancies, eq(vacancies.vacancy_id, applications.vacancy_id))
        .where(
          and(
            inArray(applications.vacancy_id, [...vacancyIds]),
            eq(vacancies.vacancy_stage, VacancyStageEnum.CLOSED),
            notExists(
              tx
                .select({ applicationEventId: applicationEvents.application_event_id })
                .from(applicationEvents)
                .where(
                  and(
                    eq(applicationEvents.application_id, applications.application_id),
                    eq(applicationEvents.application_event_source, ApplicationEventSourceEnum.VACANCY_CLOSED)
                  )
                )
            )
          )
        );

      if (closed.length === 0) {
        return [];
      }

      await tx.insert(applicationEvents).values(
        closed.map(application => ({
          application_id: application.applicationId,
          application_event_status: application.status,
          application_event_at: day,
          application_event_source: ApplicationEventSourceEnum.VACANCY_CLOSED
        }))
      );

      return closed.map(application => application.applicationId);
    });
  }

  /**
   * Add a status to the history of an application; the application takes the latest status of its history — by day,
   * then by the order of writing, the closing of its vacancy left out — as its current status. The application row is
   * locked, so two writes at once keep it right. A second event of the same e-mail is not written. With `unview`, a
   * written event takes the mark *opened* off the application
   *
   * @param {IApplicationEventCreate} event
   *
   * @returns {Promise<boolean>} false when there is no such application
   */
  async createEvent(event: IApplicationEventCreate): Promise<boolean> {
    return this.databaseService.db.transaction(async tx => {
      const [application] = await tx
        .select({ applicationId: applications.application_id })
        .from(applications)
        .where(eq(applications.application_id, event.applicationId))
        .for('no key update');

      if (!application) {
        return false;
      }

      const inserted = await tx
        .insert(applicationEvents)
        .values({
          application_id: event.applicationId,
          job_mail_message_id: event.jobMailMessageId,
          application_event_status: event.status,
          application_event_at: event.at,
          application_event_note: event.note,
          application_event_source: event.source
        })
        .onConflictDoNothing({ target: applicationEvents.job_mail_message_id })
        .returning({ applicationEventId: applicationEvents.application_event_id });

      if (inserted.length === 0) {
        return true;
      }

      if (event.unview) {
        await tx.delete(viewedRecords).where(viewedJoin(ViewedKindEnum.APPLICATION, sql`${event.applicationId}`));
      }

      await this.refreshStatus(tx, event.applicationId);

      return true;
    });
  }

  /**
   * Delete the event an e-mail wrote into the history of its application; the application takes the latest status of
   * what is left. The application row is locked, as by a write
   *
   * @param {number} jobMailMessageId
   *
   * @returns {Promise<number | undefined>} The application of the event, undefined when the e-mail wrote none
   */
  async deleteMailEvent(jobMailMessageId: number): Promise<number | undefined> {
    return this.databaseService.db.transaction(async tx => {
      const [event] = await tx
        .select({ applicationId: applicationEvents.application_id })
        .from(applicationEvents)
        .where(
          and(
            eq(applicationEvents.job_mail_message_id, jobMailMessageId),
            eq(applicationEvents.application_event_source, ApplicationEventSourceEnum.MAIL)
          )
        )
        .limit(1);

      if (!event) {
        return undefined;
      }

      await tx
        .select({ applicationId: applications.application_id })
        .from(applications)
        .where(eq(applications.application_id, event.applicationId))
        .for('no key update');
      await tx.delete(applicationEvents).where(eq(applicationEvents.job_mail_message_id, jobMailMessageId));
      await this.refreshStatus(tx, event.applicationId);

      return event.applicationId;
    });
  }

  /**
   * Set how an application was sent
   *
   * @param {number} applicationId
   * @param {ApplicationChannelEnum} channel
   *
   * @returns {Promise<boolean>} false when there is no such application
   */
  async updateChannel(applicationId: number, channel: ApplicationChannelEnum): Promise<boolean> {
    const rows = await this.databaseService.db
      .update(applications)
      .set({ application_channel: channel })
      .where(eq(applications.application_id, applicationId))
      .returning({ applicationId: applications.application_id });

    return rows.length > 0;
  }

  /**
   * The application takes the latest status of its history — by day, then by the order of writing, the closing of its
   * vacancy left out — as its current status
   *
   * @param {DatabaseExecutor} tx
   * @param {number} applicationId
   *
   * @returns {Promise<void>}
   */
  private async refreshStatus(tx: DatabaseExecutor, applicationId: number): Promise<void> {
    const [latest] = await tx
      .select({ status: applicationEvents.application_event_status, at: applicationEvents.application_event_at })
      .from(applicationEvents)
      .where(
        and(
          eq(applicationEvents.application_id, applicationId),
          ne(applicationEvents.application_event_source, ApplicationEventSourceEnum.VACANCY_CLOSED)
        )
      )
      .orderBy(desc(applicationEvents.application_event_at), desc(applicationEvents.application_event_id))
      .limit(1);

    if (latest) {
      await tx
        .update(applications)
        .set({ application_status: latest.status, application_status_at: latest.at })
        .where(eq(applications.application_id, applicationId));
    }
  }

  /**
   * The select of application rows with their vacancy, open to more conditions
   *
   * @returns {object}
   */
  private select() {
    return this.databaseService.db
      .select(ROW_COLUMNS)
      .from(applications)
      .innerJoin(vacancies, eq(vacancies.vacancy_id, applications.vacancy_id))
      .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.APPLICATION, applications.application_id))
      .$dynamic();
  }

  /**
   * What the applications are ordered by
   *
   * @param {ApplicationSortEnum} sort
   *
   * @returns {SQL}
   */
  private sortExpression(sort: ApplicationSortEnum): SQL {
    switch (sort) {
      case ApplicationSortEnum.ID: {
        return sql`${vacancies.vacancy_id}`;
      }

      case ApplicationSortEnum.APPLIED_AT: {
        return sql`${applications.application_applied_at}`;
      }

      case ApplicationSortEnum.STATUS_AT: {
        return sql`${applications.application_status_at}`;
      }

      case ApplicationSortEnum.COMPANY: {
        return sql`lower(${vacancies.vacancy_company})`;
      }
    }
  }

  /**
   * The conditions of the filter on an application row
   *
   * @param {IApplicationFilter} filter
   *
   * @returns {(SQL | undefined)[]}
   */
  private conditions(filter: IApplicationFilter): (SQL | undefined)[] {
    return [
      filter.query === undefined ? undefined : this.queryCondition(filter.query),
      filter.statuses?.length ? inArray(applications.application_status, [...filter.statuses]) : undefined,
      this.channelCondition(filter),
      filter.countries?.length
        ? inArray(
            vacancies.vacancy_country,
            filter.countries.map(country => country.toUpperCase())
          )
        : undefined,
      filter.sinceDays === undefined
        ? undefined
        : gte(applications.application_applied_at, sql`now() - make_interval(days => ${filter.sinceDays})`),
      filter.viewed === false ? isNull(viewedRecords.viewed_record_id) : undefined
    ];
  }

  /**
   * The search text names the vacancy by its id, or stands in its company or title
   *
   * @param {string} text
   *
   * @returns {SQL | undefined}
   */
  private queryCondition(text: string): SQL | undefined {
    const pattern = `%${text.replace(LIKE_SPECIAL, '\\$&')}%`;
    const vacancyId = vacancyIdOfQuery(text);

    return or(
      vacancyId === undefined ? undefined : eq(vacancies.vacancy_id, vacancyId),
      ilike(vacancies.vacancy_company, pattern),
      ilike(vacancies.vacancy_title, pattern)
    );
  }

  /**
   * The condition on the channel: one of the channels, or not told, or either
   *
   * @param {IApplicationFilter} filter
   *
   * @returns {SQL | undefined}
   */
  private channelCondition(filter: IApplicationFilter): SQL | undefined {
    const listed = filter.channels?.length ? inArray(applications.application_channel, [...filter.channels]) : undefined;
    const untold = filter.noChannel === true ? isNull(applications.application_channel) : undefined;

    if (listed && untold) {
      return or(listed, untold);
    }

    return listed ?? untold;
  }
}
