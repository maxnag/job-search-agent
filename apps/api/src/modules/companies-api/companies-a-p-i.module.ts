import { Module } from '@nestjs/common';

import { CompaniesController } from './controllers/companies.controller.js';
import { CompanyRepository } from './repositories/company.repository.js';
import { CompaniesAPIService } from './services/companies-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/companies`: the vacancies grouped by company
 */
@Module({
  controllers: [CompaniesController],
  providers: [CompanyRepository, CompaniesAPIService]
})
export class CompaniesAPIModule {}
