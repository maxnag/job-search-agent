import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IDashboard } from '@job-agent/shared';

import { dashboardQuerySchema } from '../schemas/dashboard-query.schema.js';
import { DashboardAPIService } from '../services/dashboard-a-p-i.service.js';
import { DashboardController } from './dashboard.controller.js';

describe('DashboardController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: DashboardController;
  let service: DeepMocked<DashboardAPIService>;

  beforeEach(async () => {
    service = createMock<DashboardAPIService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [{ provide: DashboardAPIService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(DashboardController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers the summary of the period and the countries asked for', async () => {
    const dashboard = { days: 30 } as IDashboard;

    service.find.mockResolvedValue(dashboard);

    await expect(subjectUnderTest.find(dashboardQuerySchema.parse({ days: '30', country: ['none', 'IL'] }))).resolves.toBe(dashboard);
    expect(service.find).toHaveBeenCalledWith(30, ['none', 'IL']);
  });

  it('asks for every country when the query names none', async () => {
    await subjectUnderTest.find(dashboardQuerySchema.parse({}));

    expect(service.find).toHaveBeenCalledWith(7, []);
  });
});
