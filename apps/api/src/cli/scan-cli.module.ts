import { type DynamicModule, Module } from '@nestjs/common';

import type { LogLevelEnum } from '@job-agent/shared';

import { createConfigModule } from '../config/config-module.factory.js';
import { BillingModule } from '../modules/billing/billing.module.js';
import { DatabaseModule } from '../modules/database/database.module.js';
import { DiscoveryModule } from '../modules/discovery/discovery.module.js';
import { JobMailModule } from '../modules/job-mail/job-mail.module.js';
import { LoggingModule } from '../modules/logging/logging.module.js';
import { QueuesModule } from '../modules/queues/queues.module.js';
import { RedisModule } from '../modules/redis/redis.module.js';
import { SearchModule } from '../modules/search/search.module.js';
import { createCLILoggerModule } from './helpers/c-l-i-logger-module.helper.js';

/**
 * Root module of `sources:scan`, `sources:add`, `sources:discover` and `job-mail:read`: the scan needs the queues to hand the vacancies
 * over to the extraction of the running API — it runs no worker and no HTTP itself
 */
@Module({
  imports: [
    createConfigModule(),
    DatabaseModule,
    RedisModule,
    QueuesModule.forCommands(),
    BillingModule,
    DiscoveryModule,
    JobMailModule,
    SearchModule
  ]
})
export class ScanCLIModule {
  /**
   * The module with the logger of a command: readable lines of the given level at the terminal, every line to Loki
   *
   * @param {LogLevelEnum} terminalLevel
   *
   * @returns {DynamicModule}
   */
  static forRoot(terminalLevel: LogLevelEnum): DynamicModule {
    return { module: ScanCLIModule, imports: [createCLILoggerModule(terminalLevel), LoggingModule] };
  }
}
