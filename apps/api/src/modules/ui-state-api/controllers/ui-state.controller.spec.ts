import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UIColorSchemeEnum, UIDeviceEnum, UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { UIStateAPIService } from '../services/ui-state-a-p-i.service.js';
import { UIStateController } from './ui-state.controller.js';

describe('UIStateController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: UIStateController;
  let dependency: DeepMocked<UIStateAPIService>;

  beforeEach(async () => {
    dependency = createMock<UIStateAPIService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [UIStateController],
      providers: [{ provide: UIStateAPIService, useValue: dependency }]
    }).compile();

    subjectUnderTest = moduleFixture.get(UIStateController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers with everything remembered', async () => {
    const state = { color_scheme: UIColorSchemeEnum.DARK, filters_open: {}, searches: { [UIStatePageEnum.VACANCIES]: 'stage=listed' } };

    dependency.findOne.mockResolvedValue(state);

    await expect(subjectUnderTest.findOne()).resolves.toEqual(state);
  });

  it('passes the query of a list on', async () => {
    await subjectUnderTest.updateSearch({ page: UIStatePageEnum.SOURCES, query: 'tab=candidates' });

    expect(dependency.updateSearch).toHaveBeenCalledWith({ page: '/sources', query: 'tab=candidates' });
  });

  it('passes the color scheme on', async () => {
    await subjectUnderTest.updateColorScheme({ colorScheme: UIColorSchemeEnum.LIGHT });

    expect(dependency.updateColorScheme).toHaveBeenCalledWith({ colorScheme: 'light' });
  });

  it('passes the filter panel on', async () => {
    await subjectUnderTest.updateFiltersOpen({ panel: UIFilterPanelEnum.APPLICATIONS, device: UIDeviceEnum.PHONE, opened: false });

    expect(dependency.updateFiltersOpen).toHaveBeenCalledWith({ panel: 'applications', device: 'phone', opened: false });
  });
});
