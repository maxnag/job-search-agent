import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum, UIDeviceEnum, UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { RedisService } from '../../redis/services/redis.service.js';
import { UIStateAPIService } from './ui-state-a-p-i.service.js';

describe('UIStateAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: UIStateAPIService;
  let redis: DeepMocked<RedisService>;

  beforeEach(async () => {
    redis = createMock<RedisService>();
    redis.hashGetAll.mockResolvedValue({});
    redis.hashSet.mockResolvedValue(undefined);
    moduleFixture = await Test.createTestingModule({
      providers: [UIStateAPIService, { provide: RedisService, useValue: redis }]
    }).compile();

    subjectUnderTest = moduleFixture.get(UIStateAPIService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findOne', () => {
    it('reads the one hash of the web and gives every remembered choice', async () => {
      redis.hashGetAll.mockResolvedValue({
        'search:/vacancies': 'stage=listed&page=3',
        'search:/resumes': '',
        color_scheme: 'dark',
        'filters_open:vacancies:desktop': '0',
        'filters_open:vacancies:phone': '1',
        'filters_open:company:desktop': '1'
      });

      await expect(subjectUnderTest.findOne()).resolves.toEqual({
        color_scheme: 'dark',
        filters_open: { vacancies: { phone: true, desktop: false }, company: { desktop: true } },
        searches: { '/vacancies': 'stage=listed&page=3', '/resumes': '' }
      });
      expect(redis.hashGetAll).toHaveBeenCalledWith('jsa:ui-state');
    });

    it('gives auto and nothing else when nothing was remembered', async () => {
      await expect(subjectUnderTest.findOne()).resolves.toEqual({ color_scheme: 'auto', filters_open: {}, searches: {} });
    });

    it('leaves out a field it does not know and a value it cannot read', async () => {
      redis.hashGetAll.mockResolvedValue({
        'search:/companies/acme': 'verdict=fit',
        'search:/uk/vacancies': 'stage=listed',
        color_scheme: 'sepia',
        'filters_open:desktop': '1',
        'filters_open:vacancies:desktop': 'yes',
        'filters_open:vacancies:tablet': '1',
        'filters_open:resumes:phone': '1'
      });

      await expect(subjectUnderTest.findOne()).resolves.toEqual({ color_scheme: 'auto', filters_open: {}, searches: {} });
    });

    it('gives the defaults with a warning when Redis does not answer', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      redis.hashGetAll.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(subjectUnderTest.findOne()).resolves.toEqual({ color_scheme: 'auto', filters_open: {}, searches: {} });
      expect(warn).toHaveBeenCalledWith({ message: 'UI state not read', reason: 'ECONNREFUSED' });
    });
  });

  describe('updates', () => {
    it('remembers the query of a list under its path, an empty one too', async () => {
      await subjectUnderTest.updateSearch({ page: UIStatePageEnum.VACANCIES, query: 'stage=listed' });
      await subjectUnderTest.updateSearch({ page: UIStatePageEnum.APPLICATIONS, query: '' });

      expect(redis.hashSet).toHaveBeenNthCalledWith(1, 'jsa:ui-state', 'search:/vacancies', 'stage=listed');
      expect(redis.hashSet).toHaveBeenNthCalledWith(2, 'jsa:ui-state', 'search:/applications', '');
    });

    it('remembers the color scheme', async () => {
      await subjectUnderTest.updateColorScheme({ colorScheme: UIColorSchemeEnum.DARK });

      expect(redis.hashSet).toHaveBeenCalledWith('jsa:ui-state', 'color_scheme', 'dark');
    });

    it.each([
      [UIFilterPanelEnum.VACANCIES, UIDeviceEnum.DESKTOP, true, 'filters_open:vacancies:desktop', '1'],
      [UIFilterPanelEnum.APPLICATIONS, UIDeviceEnum.DESKTOP, false, 'filters_open:applications:desktop', '0'],
      [UIFilterPanelEnum.COMPANY, UIDeviceEnum.PHONE, false, 'filters_open:company:phone', '0']
    ])('remembers the filter panel %s of a %s open: %s', async (panel, device, opened, field, value) => {
      await subjectUnderTest.updateFiltersOpen({ panel, device, opened });

      expect(redis.hashSet).toHaveBeenCalledWith('jsa:ui-state', field, value);
    });

    it('loses a choice Redis does not take with a warning, without failing the request', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      redis.hashSet.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(subjectUnderTest.updateColorScheme({ colorScheme: UIColorSchemeEnum.LIGHT })).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith({ message: 'UI state not remembered', field: 'color_scheme', reason: 'ECONNREFUSED' });
    });
  });
});
