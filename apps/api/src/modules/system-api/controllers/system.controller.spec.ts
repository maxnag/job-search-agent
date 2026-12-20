import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type ISystem, SystemChartPeriodEnum, SystemServiceStateEnum } from '@job-agent/shared';

import { systemChartsQuerySchema } from '../schemas/system-charts-query.schema.js';
import { SystemAPIService } from '../services/system-a-p-i.service.js';
import { SystemChartsService } from '../services/system-charts.service.js';
import { SystemController } from './system.controller.js';

describe('SystemController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SystemController;
  let system: DeepMocked<SystemAPIService>;
  let charts: DeepMocked<SystemChartsService>;

  beforeEach(async () => {
    system = createMock<SystemAPIService>();
    charts = createMock<SystemChartsService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [SystemController],
      providers: [
        { provide: SystemAPIService, useValue: system },
        { provide: SystemChartsService, useValue: charts }
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(SystemController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('gives the state and the charts of the period', async () => {
    const state = { version: '1.2.3' } as ISystem;
    const answer = { state: SystemServiceStateEnum.UP, points: [] };

    system.find.mockResolvedValue(state);
    charts.find.mockResolvedValue(answer);

    await expect(subjectUnderTest.find()).resolves.toBe(state);
    await expect(subjectUnderTest.findCharts({ period: SystemChartPeriodEnum.WEEK })).resolves.toBe(answer);
    expect(charts.find).toHaveBeenCalledWith('7d');
  });

  it('takes 6 hours by default and refuses an unknown period', () => {
    expect(systemChartsQuerySchema.parse({})).toEqual({ period: '6h' });
    expect(systemChartsQuerySchema.safeParse({ period: '2h' }).success).toBe(false);
  });
});
