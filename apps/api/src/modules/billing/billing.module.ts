import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';

import { QueueNameEnum } from '@job-agent/shared';

import { VacanciesModule } from '../vacancies/vacancies.module.js';
import { OutOfFundsService } from './services/out-of-funds.service.js';

/**
 * Flags of the paid APIs out of funds. Global: the LLM adapter and the web search client take the service when the
 * process has it — the API and the scan commands; the MCP server and `cv:import` run without Redis and without it
 */
@Global()
@Module({
  imports: [
    VacanciesModule,
    BullModule.registerQueue({ name: QueueNameEnum.SEARCH }, { name: QueueNameEnum.EMAIL }, { name: QueueNameEnum.EXTRACT })
  ],
  providers: [OutOfFundsService],
  exports: [OutOfFundsService]
})
export class BillingModule {}
