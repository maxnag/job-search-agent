import { Injectable, NotFoundException } from '@nestjs/common';

import { CompanySortEnum, type ICompanyListPage, type ICompanySummary, SortOrderEnum } from '@job-agent/shared';

import { CompaniesAPIErrorCodeEnum } from '../enums/companies-a-p-i-error-code.enum.js';
import type { ICompanyRow } from '../interfaces/company-filter.interface.js';
import { CompanyRepository } from '../repositories/company.repository.js';
import type { CompanyListQueryType } from '../schemas/company-list-query.schema.js';

/**
 * What the web UI reads about the companies: the list and one company
 */
@Injectable()
export class CompaniesAPIService {
  /**
   * @param {CompanyRepository} companyRepository
   */
  constructor(private readonly companyRepository: CompanyRepository) {}

  /**
   * One page of the companies the query selects
   *
   * @param {CompanyListQueryType} query
   *
   * @returns {Promise<ICompanyListPage>}
   */
  async findAll(query: CompanyListQueryType): Promise<ICompanyListPage> {
    const { page, pageSize, sort, order, q, country, matched, closed } = query;
    const result = await this.companyRepository.findPage(
      { query: q, countries: country, matched, closed },
      { page, pageSize, sort, order }
    );

    return { total: result.total, page, page_size: pageSize, companies: result.companies.map(company => this.summary(company)) };
  }

  /**
   * One company by its key, the closed vacancies counted apart
   *
   * @param {string} companyKey
   *
   * @throws {NotFoundException} `COMPANY_NOT_FOUND` if no vacancy has this company
   *
   * @returns {Promise<ICompanySummary>}
   */
  async findOne(companyKey: string): Promise<ICompanySummary> {
    const { companies } = await this.companyRepository.findPage(
      { companyKey, closed: true },
      { page: 1, pageSize: 1, sort: CompanySortEnum.NAME, order: SortOrderEnum.ASC }
    );
    const [company] = companies;

    if (!company) {
      throw new NotFoundException({ code: CompaniesAPIErrorCodeEnum.COMPANY_NOT_FOUND, message: `There is no company ${companyKey}` });
    }

    return this.summary(company);
  }

  /**
   * A company as the API answers it
   *
   * @param {ICompanyRow} company
   *
   * @returns {ICompanySummary}
   */
  private summary(company: ICompanyRow): ICompanySummary {
    return {
      company_key: company.companyKey,
      name: company.name,
      vacancies: company.vacancies,
      closed: company.closed,
      fit: company.fit,
      almost: company.almost,
      interested: company.interested,
      applied: company.applied,
      countries: company.countries,
      sources: company.sources.map(source => ({ source_id: source.sourceId, name: source.name })),
      last_seen_at: company.lastSeenAt.toISOString(),
      is_viewed: company.isViewed
    };
  }
}
