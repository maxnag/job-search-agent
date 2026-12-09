import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

import { createConfigModule } from './config/config-module.factory.js';
import { loggerParams } from './config/logger-params.helper.js';
import { ApplicationsAPIModule } from './modules/applications-api/applications-a-p-i.module.js';
import { CompaniesAPIModule } from './modules/companies-api/companies-a-p-i.module.js';
import { DatabaseModule } from './modules/database/database.module.js';
import { ExtractionModule } from './modules/extraction/extraction.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { JobMailWorkerModule } from './modules/job-mail/job-mail-worker.module.js';
import { LLMModule } from './modules/llm/l-l-m.module.js';
import { LoggingModule } from './modules/logging/logging.module.js';
import { MailRepliesAPIModule } from './modules/mail-replies-api/mail-replies-a-p-i.module.js';
import { NotifyModule } from './modules/notify/notify.module.js';
import { QueuesModule } from './modules/queues/queues.module.js';
import { RedisModule } from './modules/redis/redis.module.js';
import { ResumesAPIModule } from './modules/resumes-api/resumes-a-p-i.module.js';
import { SearchWorkerModule } from './modules/search/search-worker.module.js';
import { SourcesAPIModule } from './modules/sources-api/sources-a-p-i.module.js';
import { UIEventsModule } from './modules/ui-events/ui-events.module.js';
import { UIStateAPIModule } from './modules/ui-state-api/ui-state-a-p-i.module.js';
import { VacanciesAPIModule } from './modules/vacancies-api/vacancies-a-p-i.module.js';
import { ViewedAPIModule } from './modules/viewed-api/viewed-a-p-i.module.js';

/**
 * Root module of the API
 */
@Module({
  imports: [
    createConfigModule(),
    LoggerModule.forRootAsync({ inject: [ConfigService], useFactory: loggerParams }),
    LoggingModule,
    DatabaseModule,
    RedisModule,
    QueuesModule.forRoot(),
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
    MailRepliesAPIModule
  ]
})
export class AppModule {}
