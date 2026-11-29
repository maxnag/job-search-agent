import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';

import type { IApplicationCard, IApplicationListPage } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type ApplicationChannelBodyType, applicationChannelBodySchema } from '../schemas/application-channel-body.schema.js';
import { type ApplicationEventBodyType, applicationEventBodySchema } from '../schemas/application-event-body.schema.js';
import { type ApplicationListQueryType, applicationListQuerySchema } from '../schemas/application-list-query.schema.js';
import { ApplicationsAPIService } from '../services/applications-a-p-i.service.js';

/**
 * The applications for the web UI: the list, one application, a new status, the channel
 */
@Controller('api/applications')
export class ApplicationsController {
  /**
   * @param {ApplicationsAPIService} applicationsAPIService
   */
  constructor(private readonly applicationsAPIService: ApplicationsAPIService) {}

  /**
   * One page of the applications the filter selects
   *
   * @param {ApplicationListQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong value of the query
   *
   * @returns {Promise<IApplicationListPage>}
   */
  @Get()
  async findAll(@Query(new ZodValidationPipe(applicationListQuerySchema)) query: ApplicationListQueryType): Promise<IApplicationListPage> {
    return this.applicationsAPIService.findAll(query);
  }

  /**
   * One application with its history
   *
   * @param {number} applicationId
   *
   * @throws {NotFoundException} `APPLICATION_NOT_FOUND` if there is no such application
   *
   * @returns {Promise<IApplicationCard>}
   */
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) applicationId: number): Promise<IApplicationCard> {
    return this.applicationsAPIService.findOne(applicationId);
  }

  /**
   * Add a status to the history of an application
   *
   * @param {number} applicationId
   * @param {ApplicationEventBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for an unknown status, a wrong day or one after today
   * @throws {NotFoundException} `APPLICATION_NOT_FOUND` if there is no such application
   *
   * @returns {Promise<IApplicationCard>}
   */
  @Post(':id/events')
  @HttpCode(HttpStatus.CREATED)
  async createEvent(
    @Param('id', ParseIntPipe) applicationId: number,
    @Body(new ZodValidationPipe(applicationEventBodySchema)) body: ApplicationEventBodyType
  ): Promise<IApplicationCard> {
    return this.applicationsAPIService.createEvent(applicationId, body);
  }

  /**
   * Set how an application was sent
   *
   * @param {number} applicationId
   * @param {ApplicationChannelBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for an unknown channel
   * @throws {NotFoundException} `APPLICATION_NOT_FOUND` if there is no such application
   *
   * @returns {Promise<IApplicationCard>}
   */
  @Patch(':id')
  async updateChannel(
    @Param('id', ParseIntPipe) applicationId: number,
    @Body(new ZodValidationPipe(applicationChannelBodySchema)) body: ApplicationChannelBodyType
  ): Promise<IApplicationCard> {
    return this.applicationsAPIService.updateChannel(applicationId, body.channel);
  }
}
