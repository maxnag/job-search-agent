import { type DynamicModule, Module } from '@nestjs/common';

import type { LogLevelEnum } from '@job-agent/shared';

import { createConfigModule } from '../config/config-module.factory.js';
import { DatabaseModule } from '../modules/database/database.module.js';
import { LoggingModule } from '../modules/logging/logging.module.js';
import { MatchingModule } from '../modules/matching/matching.module.js';
import { ReportModule } from '../modules/report/report.module.js';
import { ResumeModule } from '../modules/resume/resume.module.js';
import { createCLILoggerModule } from './helpers/c-l-i-logger-module.helper.js';

/**
 * Root module of the commands: configuration, database and the modules a command uses — no HTTP, no queues
 */
@Module({
  imports: [createConfigModule(), DatabaseModule, ResumeModule, MatchingModule, ReportModule]
})
export class CLIModule {
  /**
   * The module with the logger of a command: readable lines of the given level at the terminal, every line to Loki
   *
   * @param {LogLevelEnum} terminalLevel
   *
   * @returns {DynamicModule}
   */
  static forRoot(terminalLevel: LogLevelEnum): DynamicModule {
    return { module: CLIModule, imports: [createCLILoggerModule(terminalLevel), LoggingModule] };
  }
}
