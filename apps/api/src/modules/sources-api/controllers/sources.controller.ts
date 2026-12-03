import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

import type {
  ISourceAddAnswer,
  ISourceCandidateDecisionAnswer,
  ISourceCandidateItem,
  ISourceListItem,
  ISourceUpdateAnswer
} from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type SourceAddBodyType, sourceAddBodySchema } from '../schemas/source-add-body.schema.js';
import {
  type SourceCandidateDecisionBodyType,
  sourceCandidateDecisionBodySchema
} from '../schemas/source-candidate-decision-body.schema.js';
import { type SourceCandidateListQueryType, sourceCandidateListQuerySchema } from '../schemas/source-candidate-list-query.schema.js';
import { type SourceListQueryType, sourceListQuerySchema } from '../schemas/source-list-query.schema.js';
import { type SourceUpdateBodyType, sourceUpdateBodySchema } from '../schemas/source-update-body.schema.js';
import { SourcesAPIService } from '../services/sources-a-p-i.service.js';

/**
 * The sources for the web UI: the list, the boards the discovery found, a new career page, the switch
 * of a source
 */
@Controller('api/sources')
export class SourcesController {
  /**
   * @param {SourcesAPIService} sourcesAPIService
   */
  constructor(private readonly sourcesAPIService: SourcesAPIService) {}

  /**
   * Every source the filter selects, switched-off ones too
   *
   * @param {SourceListQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong value of the query
   *
   * @returns {Promise<ISourceListItem[]>}
   */
  @Get()
  async findAll(@Query(new ZodValidationPipe(sourceListQuerySchema)) query: SourceListQueryType): Promise<ISourceListItem[]> {
    const { country, sort, order, ...filter } = query;

    return this.sourcesAPIService.findAll({ ...filter, countries: country }, { sort, order });
  }

  /**
   * The boards the discovery found
   *
   * @param {SourceCandidateListQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong value of the query
   *
   * @returns {Promise<ISourceCandidateItem[]>}
   */
  @Get('candidates')
  async findCandidates(
    @Query(new ZodValidationPipe(sourceCandidateListQuerySchema)) query: SourceCandidateListQueryType
  ): Promise<ISourceCandidateItem[]> {
    return this.sourcesAPIService.findCandidates({ sort: query.sort, order: query.order }, query.status);
  }

  /**
   * Decide about a candidate, as a button of its Telegram card does
   *
   * @param {number} sourceCandidateId
   * @param {SourceCandidateDecisionBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for an unknown decision
   * @throws {NotFoundException} `SOURCE_CANDIDATE_NOT_FOUND` if there is no such candidate
   *
   * @returns {Promise<ISourceCandidateDecisionAnswer>}
   */
  @Post('candidates/:id/decision')
  @HttpCode(HttpStatus.OK)
  async decide(
    @Param('id', ParseIntPipe) sourceCandidateId: number,
    @Body(new ZodValidationPipe(sourceCandidateDecisionBodySchema)) body: SourceCandidateDecisionBodyType
  ): Promise<ISourceCandidateDecisionAnswer> {
    return this.sourcesAPIService.decide(sourceCandidateId, body.decision);
  }

  /**
   * Add a career page by its link; 201 for a new source, 200 when the link already is one
   *
   * @param {SourceAddBodyType} body
   * @param {Response} response
   *
   * @throws {BadRequestException} `REQUEST_INVALID` or `SOURCE_URL_INVALID` for a wrong link
   * @throws {UnprocessableEntityException} `SOURCE_BOARD_UNREADABLE` if a board was not read, `SOURCE_PAGE_UNREADABLE` if
   * a page did not answer 200
   *
   * @returns {Promise<ISourceAddAnswer>}
   */
  @Post()
  async create(
    @Body(new ZodValidationPipe(sourceAddBodySchema)) body: SourceAddBodyType,
    @Res({ passthrough: true }) response: Response
  ): Promise<ISourceAddAnswer> {
    const answer = await this.sourcesAPIService.create(body);

    response.status(answer.created ? HttpStatus.CREATED : HttpStatus.OK);

    return answer;
  }

  /**
   * Switch a source on or off
   *
   * @param {number} sourceId
   * @param {SourceUpdateBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong body
   * @throws {NotFoundException} `SOURCE_NOT_FOUND` if there is no such source
   *
   * @returns {Promise<ISourceUpdateAnswer>}
   */
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) sourceId: number,
    @Body(new ZodValidationPipe(sourceUpdateBodySchema)) body: SourceUpdateBodyType
  ): Promise<ISourceUpdateAnswer> {
    return this.sourcesAPIService.update(sourceId, body);
  }
}
