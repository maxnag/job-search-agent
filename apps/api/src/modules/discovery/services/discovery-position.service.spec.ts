import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RedisService } from '../../redis/services/redis.service.js';
import { DiscoveryPositionService } from './discovery-position.service.js';

describe('DiscoveryPositionService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: DiscoveryPositionService;
  let redis: DeepMocked<RedisService>;

  beforeEach(async () => {
    redis = createMock<RedisService>();
    moduleFixture = await Test.createTestingModule({
      providers: [DiscoveryPositionService, { provide: RedisService, useValue: redis }]
    }).compile();

    subjectUnderTest = moduleFixture.get(DiscoveryPositionService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('reads the stored position', async () => {
    redis.hashGetAll.mockResolvedValue({ next_step: '40' });

    await expect(subjectUnderTest.read()).resolves.toBe(40);
    expect(redis.hashGetAll).toHaveBeenCalledWith('jsa:discovery');
  });

  it.each([{}, { next_step: 'x' }, { next_step: '-3' }, { next_step: '1.5' }])('starts from the first search with %o', async fields => {
    redis.hashGetAll.mockResolvedValue(fields as Record<string, string>);

    await expect(subjectUnderTest.read()).resolves.toBe(0);
  });

  it('stores the position', async () => {
    await subjectUnderTest.store(80);

    expect(redis.hashSet).toHaveBeenCalledWith('jsa:discovery', 'next_step', '80');
  });

  it('only warns when Redis does not take it — the searches are paid already', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    redis.hashSet.mockRejectedValue(new Error('Redis down'));

    await expect(subjectUnderTest.store(80)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith({ message: 'Discovery position not stored', reason: 'Redis down' });
  });
});
