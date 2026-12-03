import { Injectable } from '@nestjs/common';

import { viewedRecords } from '@job-agent/db';
import type { ViewedKindEnum } from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';

/**
 * Stores which records the owner opened
 */
@Injectable()
export class ViewedRecordRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Mark a record as opened; one already marked keeps its first time
   *
   * @param {ViewedKindEnum} kind
   * @param {string} key
   *
   * @returns {Promise<void>}
   */
  async create(kind: ViewedKindEnum, key: string): Promise<void> {
    await this.databaseService.db
      .insert(viewedRecords)
      .values({ viewed_record_kind: kind, viewed_record_key: key })
      .onConflictDoNothing({ target: [viewedRecords.viewed_record_kind, viewedRecords.viewed_record_key] });
  }
}
