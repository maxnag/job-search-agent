import { Module } from '@nestjs/common';

import { ApplicationsModule } from '../applications/applications.module.js';
import { ApplicationsController } from './controllers/applications.controller.js';
import { ApplicationsAPIService } from './services/applications-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/applications`: the applications with their history
 */
@Module({
  imports: [ApplicationsModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsAPIService]
})
export class ApplicationsAPIModule {}
