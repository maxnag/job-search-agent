import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ViewedKindEnum } from '@job-agent/shared';

import { ViewedAPIService } from '../services/viewed-a-p-i.service.js';
import { ViewedController } from './viewed.controller.js';

describe('ViewedController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ViewedController;
  let dependency: DeepMocked<ViewedAPIService>;

  beforeEach(async () => {
    dependency = createMock<ViewedAPIService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [ViewedController],
      providers: [{ provide: ViewedAPIService, useValue: dependency }]
    }).compile();

    subjectUnderTest = moduleFixture.get(ViewedController);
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

    expect(dependency.create).toHaveBeenCalledWith({ kind: ViewedKindEnum.VACANCY, key: '7' });
  });
});
