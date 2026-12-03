import { Injectable } from '@nestjs/common';
import { type SQL, and, asc, desc, eq, ilike, inArray, ne, sql } from 'drizzle-orm';

import { sources, vacancies, vacancyActions, viewedRecords } from '@job-agent/db';
import { CompanySortEnum, SortOrderEnum, VacancyActionKindEnum, VacancyStageEnum, ViewedKindEnum } from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import { bestVerdicts } from '../../report/helpers/best-verdicts.helper.js';
import { companyKey } from '../../report/helpers/company-key.helper.js';
import { isGroupViewed, viewedJoin } from '../../viewed-api/helpers/viewed-record.helper.js';
import type { ICompanyFilter, ICompanyPage, ICompanyPageRequest, ICompanyRow } from '../interfaces/company-filter.interface.js';

/**
 * Characters `LIKE` reads as wildcards or as its escape
 *
 * @type {RegExp}
 */
const LIKE_SPECIAL = /[\\%_]/g;

/**
 * Groups the vacancies by company — the normalized company name of their dedup key
 */
@Injectable()
export class CompanyRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * One page of the companies the filter selects, in the order asked for, with the number of all of them. A vacancy
   * counts as `fit` when it fits the current resume of some profile, as `almost` when it almost fits some and fits none
   *
   * @param {ICompanyFilter} filter
   * @param {ICompanyPageRequest} request
   *
   * @returns {Promise<ICompanyPage>}
   */
  async findPage(filter: ICompanyFilter, request: ICompanyPageRequest): Promise<ICompanyPage> {
    const { db } = this.databaseService;
    const latestActions = db
      .selectDistinctOn([vacancyActions.vacancy_id], { vacancyId: vacancyActions.vacancy_id, kind: vacancyActions.vacancy_action_kind })
      .from(vacancyActions)
      .orderBy(asc(vacancyActions.vacancy_id), desc(vacancyActions.vacancy_action_id))
      .as('latest_actions');
    const best = bestVerdicts(db);
    const open = sql`${vacancies.vacancy_stage} <> ${VacancyStageEnum.CLOSED}`;
    const fit = sql`${open} and coalesce(${best.fit}, false)`;
    const almost = sql`${open} and coalesce(${best.almost}, false) and not coalesce(${best.fit}, false)`;
    const counts = {
      vacancies: sql<number>`count(*) filter (where ${open})`.mapWith(Number),
      fit: sql<number>`count(*) filter (where ${fit})`.mapWith(Number),
      almost: sql<number>`count(*) filter (where ${almost})`.mapWith(Number),
      lastSeenAt: sql<Date>`max(${vacancies.vacancy_last_seen_at})`.mapWith(vacancies.vacancy_last_seen_at)
    };
    const name = sql<string>`mode() within group (order by ${vacancies.vacancy_company})`;
    const direction = request.order === SortOrderEnum.ASC ? asc : desc;
    const rows = await db
      .select({
        companyKey: companyKey(),
        name,
        ...counts,
        closed: sql<number>`count(*) filter (where not (${open}))`.mapWith(Number),
        interested: sql<number>`count(*) filter (where ${latestActions.kind} = ${VacancyActionKindEnum.INTERESTED})`.mapWith(Number),
        applied: sql<number>`count(*) filter (where ${latestActions.kind} = ${VacancyActionKindEnum.APPLIED})`.mapWith(Number),
        countries: sql<
          string[]
        >`coalesce(array_agg(distinct ${vacancies.vacancy_country} order by ${vacancies.vacancy_country}) filter (where ${vacancies.vacancy_country} is not null), '{}')`,
        sources: sql<
          { source_id: number; name: string }[]
        >`jsonb_agg(distinct jsonb_build_object('source_id', ${sources.source_id}, 'name', ${sources.source_name}))`,
        isViewed: isGroupViewed(),
        total: sql<number>`count(*) over ()`.mapWith(Number)
      })
      .from(vacancies)
      .innerJoin(sources, eq(sources.source_id, vacancies.source_id))
      .leftJoin(latestActions, eq(latestActions.vacancyId, vacancies.vacancy_id))
      .leftJoin(best, eq(best.vacancyId, vacancies.vacancy_id))
      .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.COMPANY, companyKey()))
      .where(and(...this.conditions(filter)))
      .groupBy(companyKey())
      .having(filter.matched === true ? sql`count(*) filter (where ${fit} or ${almost}) > 0` : undefined)
      .orderBy(direction(this.sortExpression(request.sort, counts, name)), asc(companyKey()))
      .limit(request.pageSize)
      .offset((request.page - 1) * request.pageSize);

    return {
      total: rows[0]?.total ?? 0,
      companies: rows.map(({ total: _total, ...row }): ICompanyRow => ({
        ...row,
        sources: row.sources
          .map(source => ({ sourceId: source.source_id, name: source.name }))
          .sort((left, right) => left.name.localeCompare(right.name))
      }))
    };
  }

  /**
   * What the companies are ordered by
   *
   * @param {CompanySortEnum} sort
   * @param {{ vacancies: SQL, fit: SQL, almost: SQL, lastSeenAt: SQL }} counts
   * @param counts.vacancies
   * @param counts.fit
   * @param counts.almost
   * @param counts.lastSeenAt
   * @param {SQL} name
   *
   * @returns {SQL}
   */
  private sortExpression(
    sort: CompanySortEnum,
    counts: { readonly vacancies: SQL; readonly fit: SQL; readonly almost: SQL; readonly lastSeenAt: SQL },
    name: SQL
  ): SQL {
    switch (sort) {
      case CompanySortEnum.MATCHED: {
        return sql`${counts.fit} + ${counts.almost}`;
      }

      case CompanySortEnum.VACANCIES: {
        return counts.vacancies;
      }

      case CompanySortEnum.NAME: {
        return sql`lower(${name})`;
      }

      case CompanySortEnum.LAST_SEEN_AT: {
        return counts.lastSeenAt;
      }
    }
  }

  /**
   * The conditions of the filter on a vacancy row
   *
   * @param {ICompanyFilter} filter
   *
   * @returns {(SQL | undefined)[]}
   */
  private conditions(filter: ICompanyFilter): (SQL | undefined)[] {
    return [
      filter.closed === true ? undefined : ne(vacancies.vacancy_stage, VacancyStageEnum.CLOSED),
      filter.companyKey === undefined ? undefined : eq(companyKey(), filter.companyKey),
      filter.query === undefined ? undefined : ilike(vacancies.vacancy_company, `%${filter.query.replace(LIKE_SPECIAL, '\\$&')}%`),
      filter.countries?.length
        ? inArray(
            vacancies.vacancy_country,
            filter.countries.map(country => country.toUpperCase())
          )
        : undefined
    ];
  }
}
