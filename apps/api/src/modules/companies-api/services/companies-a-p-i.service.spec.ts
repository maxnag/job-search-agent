import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CompanySortEnum, SortOrderEnum } from '@job-agent/shared';

import type { ICompanyRow } from '../interfaces/company-filter.interface.js';
import { CompanyRepository } from '../repositories/company.repository.js';
import { CompaniesAPIService } from './companies-a-p-i.service.js';

const ROW: ICompanyRow = {
  companyKey: 'acme',
  name: 'Acme',
  vacancies: 12,
  closed: 0,
  fit: 2,
  almost: 3,
  interested: 1,
  applied: 0,
  countries: ['IL'],
  sources: [{ sourceId: 3, name: 'Acme' }],
  lastSeenAt: new Date('2026-11-28T06:00:00Z'),
  isViewed: false
};

describe('CompaniesAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: CompaniesAPIService;
  let repository: DeepMocked<CompanyRepository>;

  beforeEach(async () => {
    repository = createMock<CompanyRepository>();
    moduleFixture = await Test.createTestingModule({
      providers: [CompaniesAPIService, { provide: CompanyRepository, useValue: repository }]
    }).compile();

    subjectUnderTest = moduleFixture.get(CompaniesAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findAll', () => {
    it('maps the query onto the filter and answers the page with ISO dates', async () => {
      repository.findPage.mockResolvedValue({ total: 1, companies: [ROW] });

      const page = await subjectUnderTest.findAll({
        q: 'acme',
        country: ['IL'],
        matched: true,
        closed: undefined,
        sort: CompanySortEnum.MATCHED,
        order: SortOrderEnum.DESC,
        page: 2,
        pageSize: 25
      });

      expect(repository.findPage).toHaveBeenCalledWith(
        { query: 'acme', countries: ['IL'], matched: true, closed: undefined },
        { page: 2, pageSize: 25, sort: CompanySortEnum.MATCHED, order: SortOrderEnum.DESC }
      );
      expect(page).toEqual({
        total: 1,
        page: 2,
        page_size: 25,
        companies: [
          {
            company_key: 'acme',
            name: 'Acme',
            vacancies: 12,
            closed: 0,
            fit: 2,
            almost: 3,
            interested: 1,
            applied: 0,
            countries: ['IL'],
            sources: [{ source_id: 3, name: 'Acme' }],
            last_seen_at: '2026-11-28T06:00:00.000Z',
            is_viewed: false
          }
        ]
      });
    });
  });

  describe('findOne', () => {
    it('reads one company with its closed vacancies counted', async () => {
      repository.findPage.mockResolvedValue({ total: 1, companies: [ROW] });

      await expect(subjectUnderTest.findOne('acme')).resolves.toMatchObject({ company_key: 'acme', name: 'Acme' });
      expect(repository.findPage).toHaveBeenCalledWith(
        { companyKey: 'acme', closed: true },
        expect.objectContaining({ page: 1, pageSize: 1 })
      );
    });

    it('answers COMPANY_NOT_FOUND for a key no vacancy has', async () => {
      repository.findPage.mockResolvedValue({ total: 0, companies: [] });

      await expect(subjectUnderTest.findOne('nobody')).rejects.toThrow(NotFoundException);
      await expect(subjectUnderTest.findOne('nobody')).rejects.toMatchObject({ response: { code: 'COMPANY_NOT_FOUND' } });
    });
  });
});
