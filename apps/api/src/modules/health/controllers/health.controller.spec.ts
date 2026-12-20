import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IHealthStatus } from '../interfaces/health-report.interface.js';
import { HealthService } from '../services/health.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: HealthController;
  let health: DeepMocked<HealthService>;

  beforeEach(async () => {
    health = createMock<HealthService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: health }]
    }).compile();

    subjectUnderTest = moduleFixture.get(HealthController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers the report when the application is healthy', async () => {
    const report: IHealthStatus = {
      status: 'ok',
      version: '1.2.3',
      uptime_seconds: 60,
      out_of_funds: [],
      checks: { postgres: 'up', redis: 'up' }
    };

    health.check.mockResolvedValue(report);

    await expect(subjectUnderTest.check()).resolves.toEqual(report);
  });

  it('answers 503 with the same report when it is not', async () => {
    const report: IHealthStatus = {
      status: 'error',
      version: '1.2.3',
      uptime_seconds: 60,
      out_of_funds: [],
      checks: { postgres: 'up', redis: 'down' }
    };

    health.check.mockResolvedValue(report);

    const error = await subjectUnderTest.check().catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual(report);
  });
});
