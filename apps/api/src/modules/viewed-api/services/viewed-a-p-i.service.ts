import { Injectable, Logger } from '@nestjs/common';

import { ViewedRecordRepository } from '../repositories/viewed-record.repository.js';
import type { ViewedBodyType } from '../schemas/viewed-body.schema.js';

/**
 * What the web UI writes when the owner opens a record; the lists read the mark in their own queries
 */
@Injectable()
export class ViewedAPIService {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ViewedAPIService.name);

  /**
   * @param {ViewedRecordRepository} viewedRecordRepository
   */
  constructor(private readonly viewedRecordRepository: ViewedRecordRepository) {}

  /**
   * Mark a record as opened
   *
   * @param {ViewedBodyType} body
   *
   * @returns {Promise<void>}
   */
  async create(body: ViewedBodyType): Promise<void> {
    await this.viewedRecordRepository.create(body.kind, body.key);

    this.logger.debug({ message: 'Record opened', kind: body.kind, key: body.key });
  }
}
