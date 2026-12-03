import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ViewedKindEnum } from '@job-agent/shared';

import { ViewedRecordRepository } from '../repositories/viewed-record.repository.js';
import { ViewedAPIService } from './viewed-a-p-i.service.js';

describe('ViewedAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ViewedAPIService;
  let dependency: DeepMocked<ViewedRecordRepository>;

  beforeEach(async () => {
    dependency = createMock<ViewedRecordRepository>();
    moduleFixture = await Test.createTestingModule({
      providers: [ViewedAPIService, { provide: ViewedRecordRepository, useValue: dependency }]
    }).compile();

    subjectUnderTest = moduleFixture.get(ViewedAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('passes the opened record on', async () => {
    dependency.create.mockResolvedValue(undefined);

    await subjectUnderTest.create({ kind: ViewedKindEnum.VACANCY, key: '7' });

    expect(dependency.create).toHaveBeenCalledWith(ViewedKindEnum.VACANCY, '7');
  });
});
