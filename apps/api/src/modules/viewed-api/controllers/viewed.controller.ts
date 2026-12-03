import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type ViewedBodyType, viewedBodySchema } from '../schemas/viewed-body.schema.js';
import { ViewedAPIService } from '../services/viewed-a-p-i.service.js';

/**
 * The marks *opened* of the web UI
 */
@Controller('api/viewed')
export class ViewedController {
  /**
   * @param {ViewedAPIService} viewedAPIService
   */
  constructor(private readonly viewedAPIService: ViewedAPIService) {}

  /**
   * Mark a record as opened
   *
   * @param {ViewedBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` if the body is wrong
   *
   * @returns {Promise<void>}
   */
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async create(@Body(new ZodValidationPipe(viewedBodySchema)) body: ViewedBodyType): Promise<void> {
    await this.viewedAPIService.create(body);
  }
}
