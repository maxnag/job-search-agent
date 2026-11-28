import { Controller, Get, Param, Query } from '@nestjs/common';

import type { ICompanyListPage, ICompanySummary } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type CompanyListQueryType, companyListQuerySchema } from '../schemas/company-list-query.schema.js';
import { CompaniesAPIService } from '../services/companies-a-p-i.service.js';

/**
 * The companies for the web UI: the vacancies grouped by the normalized company name
 */
@Controller('api/companies')
export class CompaniesController {
  /**
   * @param {CompaniesAPIService} companiesAPIService
   */
  constructor(private readonly companiesAPIService: CompaniesAPIService) {}

  /**
   * One page of the companies the filter selects
   *
   * @param {CompanyListQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong value of the query
   *
   * @returns {Promise<ICompanyListPage>}
   */
  @Get()
  async findAll(@Query(new ZodValidationPipe(companyListQuerySchema)) query: CompanyListQueryType): Promise<ICompanyListPage> {
    return this.companiesAPIService.findAll(query);
  }

  /**
   * One company by its key
   *
   * @param {string} companyKey
   *
   * @throws {NotFoundException} `COMPANY_NOT_FOUND` if no vacancy has this company
   *
   * @returns {Promise<ICompanySummary>}
   */
  @Get(':key')
  async findOne(@Param('key') companyKey: string): Promise<ICompanySummary> {
    return this.companiesAPIService.findOne(companyKey);
  }
}
