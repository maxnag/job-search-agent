import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

import { MCPServerNameEnum } from '@job-agent/mcp';

import { createConfigModule } from '../config/config-module.factory.js';
import type { IEnv } from '../config/env.schema.js';
import { DatabaseModule } from '../modules/database/database.module.js';
import { JobsDBModule } from '../modules/jobs-db/jobs-db.module.js';
import { logSettings } from '../modules/logging/helpers/log-settings.helper.js';
import { mcpLoggerParams } from '../modules/logging/helpers/logger-params.helper.js';
import { LoggingModule } from '../modules/logging/logging.module.js';

/**
 * Root module of the MCP servers: configuration, a logger that writes to stderr only, the database and the tools — no
 * HTTP, no queues
 */
@Module({
  imports: [
    createConfigModule(),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<IEnv, true>) => mcpLoggerParams(logSettings(configService), MCPServerNameEnum.JOBS_DB)
    }),
    LoggingModule,
    DatabaseModule,
    JobsDBModule
  ]
})
export class MCPModule {}
