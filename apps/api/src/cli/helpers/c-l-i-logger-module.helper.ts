import type { DynamicModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

import type { LogLevelEnum } from '@job-agent/shared';

import type { IEnv } from '../../config/env.schema.js';
import { logSettings } from '../../modules/logging/helpers/log-settings.helper.js';
import { cliLoggerParams } from '../../modules/logging/helpers/logger-params.helper.js';

/**
 * Logger of a command: readable lines of the given level at the terminal, every line to Loki under `cli`
 *
 * @param {LogLevelEnum} terminalLevel
 *
 * @returns {DynamicModule}
 */
export function createCLILoggerModule(terminalLevel: LogLevelEnum): DynamicModule {
  return LoggerModule.forRootAsync({
    inject: [ConfigService],
    useFactory: (configService: ConfigService<IEnv, true>) => cliLoggerParams(logSettings(configService), terminalLevel)
  });
}
