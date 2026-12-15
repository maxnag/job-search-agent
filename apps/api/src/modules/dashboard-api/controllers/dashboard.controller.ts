import { Controller, Get, Query } from '@nestjs/common';

import type { IDashboard } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type DashboardQueryType, dashboardQuerySchema } from '../schemas/dashboard-query.schema.js';
import { DashboardAPIService } from '../services/dashboard-a-p-i.service.js';

/**
 * The home page of the web UI: the summary of a period
 */
@Controller('api/dashboard')
export class DashboardController {
  /**
   * @param {DashboardAPIService} dashboardAPIService
   */
  constructor(private readonly dashboardAPIService: DashboardAPIService) {}

  /**
   * The summary of the period the query names, the vacancies of the countries it names
   *
   * @param {DashboardQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a period that is not one of `DASHBOARD_PERIODS`
   *
   * @returns {Promise<IDashboard>}
   */
  @Get()
  async find(@Query(new ZodValidationPipe(dashboardQuerySchema)) query: DashboardQueryType): Promise<IDashboard> {
    return this.dashboardAPIService.find(query.days, query.country ?? []);
  }
}
