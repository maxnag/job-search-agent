import { Module } from '@nestjs/common';

import { HealthModule } from '../health/health.module.js';
import { LLMModule } from '../llm/l-l-m.module.js';
import { PrometheusClient } from './clients/prometheus.client.js';
import { SystemController } from './controllers/system.controller.js';
import { LLMSpendRepository } from './repositories/l-l-m-spend.repository.js';
import { SlowQueryRepository } from './repositories/slow-query.repository.js';
import { SystemAPIService } from './services/system-a-p-i.service.js';
import { SystemChartsService } from './services/system-charts.service.js';

/**
 * REST API of the web UI under `/api/system`: the state of the agent, its spend on the LLM and its resources
 */
@Module({
  imports: [HealthModule, LLMModule],
  controllers: [SystemController],
  providers: [PrometheusClient, LLMSpendRepository, SlowQueryRepository, SystemAPIService, SystemChartsService]
})
export class SystemAPIModule {}
