import { Body, Controller, Get, HttpCode, HttpStatus, Put } from '@nestjs/common';

import type { IUIState } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type UIStateColorSchemeBodyType, uiStateColorSchemeBodySchema } from '../schemas/ui-state-color-scheme-body.schema.js';
import { type UIStateFiltersOpenBodyType, uiStateFiltersOpenBodySchema } from '../schemas/ui-state-filters-open-body.schema.js';
import { type UIStateSearchBodyType, uiStateSearchBodySchema } from '../schemas/ui-state-search-body.schema.js';
import { UIStateAPIService } from '../services/ui-state-a-p-i.service.js';

/**
 * What the web UI remembers of the owner's choices: the query of each list, the color scheme, the filter panel
 */
@Controller('api/ui-state')
export class UIStateController {
  /**
   * @param {UIStateAPIService} uiStateAPIService
   */
  constructor(private readonly uiStateAPIService: UIStateAPIService) {}

  /**
   * Everything remembered
   *
   * @returns {Promise<IUIState>}
   */
  @Get()
  async findOne(): Promise<IUIState> {
    return this.uiStateAPIService.findOne();
  }

  /**
   * Remember the query of a list
   *
   * @param {UIStateSearchBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` if the body is wrong
   *
   * @returns {Promise<void>}
   */
  @Put('search')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateSearch(@Body(new ZodValidationPipe(uiStateSearchBodySchema)) body: UIStateSearchBodyType): Promise<void> {
    await this.uiStateAPIService.updateSearch(body);
  }

  /**
   * Remember the color scheme
   *
   * @param {UIStateColorSchemeBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` if the body is wrong
   *
   * @returns {Promise<void>}
   */
  @Put('color-scheme')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateColorScheme(@Body(new ZodValidationPipe(uiStateColorSchemeBodySchema)) body: UIStateColorSchemeBodyType): Promise<void> {
    await this.uiStateAPIService.updateColorScheme(body);
  }

  /**
   * Remember whether the filter panel is open on a kind of screen
   *
   * @param {UIStateFiltersOpenBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` if the body is wrong
   *
   * @returns {Promise<void>}
   */
  @Put('filters-open')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateFiltersOpen(@Body(new ZodValidationPipe(uiStateFiltersOpenBodySchema)) body: UIStateFiltersOpenBodyType): Promise<void> {
    await this.uiStateAPIService.updateFiltersOpen(body);
  }
}
