import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CompanySortEnum, type ICompanyListPage, type ICompanySummary, SortOrderEnum } from '@job-agent/shared';

import { CompaniesAPIService } from '../services/companies-a-p-i.service.js';
import { CompaniesController } from './companies.controller.js';

describe('CompaniesController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: CompaniesController;
  let service: DeepMocked<CompaniesAPIService>;

  beforeEach(async () => {
    service = createMock<CompaniesAPIService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [CompaniesController],
      providers: [{ provide: CompaniesAPIService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(CompaniesController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers a page of the companies', async () => {
    const page: ICompanyListPage = { total: 0, page: 1, pageSize: 25, companies: [] };
    const query = { sort: CompanySortEnum.MATCHED, order: SortOrderEnum.DESC, page: 1, pageSize: 25 };

    service.findAll.mockResolvedValue(page);

    await expect(subjectUnderTest.findAll(query)).resolves.toBe(page);
    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('answers one company by its key', async () => {
    const company = { companyKey: 'acme' } as ICompanySummary;

    service.findOne.mockResolvedValue(company);

    await expect(subjectUnderTest.findOne('acme')).resolves.toBe(company);
  });

  it('passes on a company that does not exist', async () => {
    service.findOne.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.findOne('nobody')).rejects.toThrow(NotFoundException);
  });
});
