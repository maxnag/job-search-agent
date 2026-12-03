import { Module } from '@nestjs/common';

import { ViewedController } from './controllers/viewed.controller.js';
import { ViewedRecordRepository } from './repositories/viewed-record.repository.js';
import { ViewedAPIService } from './services/viewed-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/viewed`: the records the owner opened
 */
@Module({
  controllers: [ViewedController],
  providers: [ViewedAPIService, ViewedRecordRepository]
})
export class ViewedAPIModule {}
