import { Module } from '@nestjs/common';

import { ATSModule } from '../ats/a-t-s.module.js';
import { CrawlerModule } from '../crawler/crawler.module.js';
import { LLMModule } from '../llm/l-l-m.module.js';
import { ResumeModule } from '../resume/resume.module.js';
import { SourceRepository } from './repositories/source.repository.js';
import { ATSListingService } from './services/a-t-s-listing.service.js';
import { ListingExtractionService } from './services/listing-extraction.service.js';
import { ProfilePreferencesService } from './services/profile-preferences.service.js';
import { SourceRegistrationService } from './services/source-registration.service.js';

/**
 * Adding a source and reading the listings it needs — no queue and no Redis, so an MCP server can use it
 */
@Module({
  imports: [ATSModule, CrawlerModule, LLMModule, ResumeModule],
  providers: [SourceRepository, ListingExtractionService, ATSListingService, ProfilePreferencesService, SourceRegistrationService],
  exports: [SourceRepository, ListingExtractionService, ATSListingService, ProfilePreferencesService, SourceRegistrationService]
})
export class SourceRegistrationModule {}
