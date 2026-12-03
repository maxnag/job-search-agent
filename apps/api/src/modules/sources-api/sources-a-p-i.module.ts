import { Module } from '@nestjs/common';

import { DiscoveryModule } from '../discovery/discovery.module.js';
import { SearchModule } from '../search/search.module.js';
import { VacanciesModule } from '../vacancies/vacancies.module.js';
import { SourcesController } from './controllers/sources.controller.js';
import { SourceListRepository } from './repositories/source-list.repository.js';
import { SourcesAPIService } from './services/sources-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/sources`: the sources, the discovery candidates and the decisions about them —
 * the same as the buttons of a Telegram card — and a new career page, added by the same registration as `sources:add`,
 * and the switch of a source
 */
@Module({
  imports: [SearchModule, DiscoveryModule, VacanciesModule],
  controllers: [SourcesController],
  providers: [SourceListRepository, SourcesAPIService]
})
export class SourcesAPIModule {}
