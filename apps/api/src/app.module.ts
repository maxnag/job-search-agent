import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule, type Params } from 'nestjs-pino';

import { LogServiceNameEnum } from '@job-agent/shared';

import { createConfigModule } from './config/config-module.factory.js';
import type { IEnv } from './config/env.schema.js';
import { ApplicationsAPIModule } from './modules/applications-api/applications-a-p-i.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { CompaniesAPIModule } from './modules/companies-api/companies-a-p-i.module.js';
import { DashboardAPIModule } from './modules/dashboard-api/dashboard-a-p-i.module.js';
import { DatabaseModule } from './modules/database/database.module.js';
import { ExtractionModule } from './modules/extraction/extraction.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { JobMailWorkerModule } from './modules/job-mail/job-mail-worker.module.js';
import { LifecycleModule } from './modules/lifecycle/lifecycle.module.js';
import { LLMModule } from './modules/llm/l-l-m.module.js';
import { logSettings } from './modules/logging/helpers/log-settings.helper.js';
import { serverLoggerParams } from './modules/logging/helpers/logger-params.helper.js';
import { LoggingModule } from './modules/logging/logging.module.js';
import { MailRepliesAPIModule } from './modules/mail-replies-api/mail-replies-a-p-i.module.js';
import { MetricsModule } from './modules/metrics/metrics.module.js';
import { NotifyModule } from './modules/notify/notify.module.js';
import { QueuesModule } from './modules/queues/queues.module.js';
import { RedisModule } from './modules/redis/redis.module.js';
import { ResumesAPIModule } from './modules/resumes-api/resumes-a-p-i.module.js';
import { SearchWorkerModule } from './modules/search/search-worker.module.js';
import { SourcesAPIModule } from './modules/sources-api/sources-a-p-i.module.js';
import { SystemAPIModule } from './modules/system-api/system-a-p-i.module.js';
import { UIEventsModule } from './modules/ui-events/ui-events.module.js';
import { UIStateAPIModule } from './modules/ui-state-api/ui-state-a-p-i.module.js';
import { VacanciesAPIModule } from './modules/vacancies-api/vacancies-a-p-i.module.js';
import { ViewedAPIModule } from './modules/viewed-api/viewed-a-p-i.module.js';

/**
 * Paths of the API that write no request line, with everything under them: polled by Docker and monitors, or a stream
 * the web opens again on every reconnect — they would bury the real events
 *
 * @type {readonly string[]}
 */
const UNLOGGED_PATHS: readonly string[] = ['/health', '/api/events'];

/**
 * Settings of the API logger: the paths above and Bull Board, whose open tab polls itself, write no request line
 *
 * @param {ConfigService<IEnv, true>} configService
 *
 * @returns {Params}
 */
function apiLoggerParams(configService: ConfigService<IEnv, true>): Params {
  const unloggedPaths = [...UNLOGGED_PATHS, configService.get('BULL_BOARD_PATH', { infer: true })];

  return serverLoggerParams(logSettings(configService), LogServiceNameEnum.API, unloggedPaths);
}

/**
 * Root module of the API
 */
@Module({
  imports: [
    createConfigModule(),
    LoggerModule.forRootAsync({ inject: [ConfigService], useFactory: apiLoggerParams }),
    LoggingModule,
    LifecycleModule,
    DatabaseModule,
    RedisModule,
    QueuesModule.forRoot(),
    MetricsModule,
    BillingModule,
    LLMModule,
    HealthModule,
    SearchWorkerModule,
    ExtractionModule,
    JobMailWorkerModule,
    NotifyModule,
    VacanciesAPIModule,
    CompaniesAPIModule,
    SourcesAPIModule,
    ResumesAPIModule,
    ApplicationsAPIModule,
    UIStateAPIModule,
    UIEventsModule,
    ViewedAPIModule,
    MailRepliesAPIModule,
    DashboardAPIModule,
    SystemAPIModule
  ]
})
export class AppModule {}
