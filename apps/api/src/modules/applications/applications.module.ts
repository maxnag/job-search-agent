import { Module } from '@nestjs/common';

import { ApplicationRepository } from './repositories/application.repository.js';
import { ApplicationService } from './services/application.service.js';

/**
 * The applications of the owner: opened by the choice `applied`, one per vacancy, with the history of their statuses
 */
@Module({
  providers: [ApplicationRepository, ApplicationService],
  exports: [ApplicationRepository, ApplicationService]
})
export class ApplicationsModule {}
