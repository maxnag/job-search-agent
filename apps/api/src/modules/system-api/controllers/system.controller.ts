import { Controller, Get, Query } from '@nestjs/common';

import type { ISystem, ISystemCharts } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type SystemChartsQueryType, systemChartsQuerySchema } from '../schemas/system-charts-query.schema.js';
import { SystemAPIService } from '../services/system-a-p-i.service.js';
import { SystemChartsService } from '../services/system-charts.service.js';

/**
 * The page "System" of the web UI
 */
@Controller('api/system')
export class SystemController {
  /**
   * @param {SystemAPIService} systemAPIService
   * @param {SystemChartsService} systemChartsService
   */
  constructor(
    private readonly systemAPIService: SystemAPIService,
    private readonly systemChartsService: SystemChartsService
  ) {}

  /**
   * The state of the agent now
   *
   * @returns {Promise<ISystem>}
   */
  @Get()
  async find(): Promise<ISystem> {
    return this.systemAPIService.find();
  }

  /**
   * The charts of the period the query names
   *
   * @param {SystemChartsQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a period that is not one of `SystemChartPeriodEnum`
   *
   * @returns {Promise<ISystemCharts>}
   */
  @Get('charts')
  async findCharts(@Query(new ZodValidationPipe(systemChartsQuerySchema)) query: SystemChartsQueryType): Promise<ISystemCharts> {
    return this.systemChartsService.find(query.period);
  }
}
