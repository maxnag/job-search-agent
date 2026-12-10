import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { QueueNameEnum } from '@job-agent/shared';

import { CrawlerModule } from '../crawler/crawler.module.js';
import { VacanciesModule } from '../vacancies/vacancies.module.js';
import { ListingLinkRepository } from './repositories/listing-link.repository.js';
import { FeedListingService } from './services/feed-listing.service.js';
import { ListingPagesService } from './services/listing-pages.service.js';
import { SourceScanOrchestrator } from './services/source-scan.orchestrator.js';
import { SourceRegistrationModule } from './source-registration.module.js';

/**
 * Scans of the career pages: listing extraction, the code filter, the scan itself — no worker, so a command can use it
 */
@Module({
  imports: [CrawlerModule, SourceRegistrationModule, VacanciesModule, BullModule.registerQueue({ name: QueueNameEnum.SEARCH })],
  providers: [FeedListingService, ListingLinkRepository, ListingPagesService, SourceScanOrchestrator],
  exports: [SourceRegistrationModule, SourceScanOrchestrator]
})
export class SearchModule {}
