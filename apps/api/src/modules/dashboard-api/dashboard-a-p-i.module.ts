import { Module } from '@nestjs/common';

import { DashboardController } from './controllers/dashboard.controller.js';
import { DashboardRepository } from './repositories/dashboard.repository.js';
import { DashboardAPIService } from './services/dashboard-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/dashboard`: the summary of the home page
 */
@Module({
  controllers: [DashboardController],
  providers: [DashboardRepository, DashboardAPIService]
})
export class DashboardAPIModule {}
