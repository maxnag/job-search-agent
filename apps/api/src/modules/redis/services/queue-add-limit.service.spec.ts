import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { QueueAddLimitService } from './queue-add-limit.service.js';

const timers = vi.hoisted(() => ({ setTimeout: vi.fn() }));

vi.mock('node:timers/promises', () => timers);

/**
 * A promise that never settles
 *
 * @returns {Promise<never>}
 */
async function never(): Promise<never> {
  return new Promise<never>(() => undefined);
}

describe('QueueAddLimitService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: QueueAddLimitService;
  let warn: MockInstance<Logger['warn']>;

  beforeEach(async () => {
    timers.setTimeout.mockReset().mockImplementation(never);
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    moduleFixture = await Test.createTestingModule({
      providers: [QueueAddLimitService, { provide: ConfigService, useValue: createConfigMock({ QUEUE_ADD_TIMEOUT_MS: 2000 }) }]
    }).compile();

    subjectUnderTest = moduleFixture.get(QueueAddLimitService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('tells a job added within the limit and keeps quiet', async () => {
    await expect(subjectUnderTest.run(async () => Promise.resolve(), { vacancy_id: 7 })).resolves.toBe(true);

    expect(timers.setTimeout).toHaveBeenCalledWith(2000, false, { ref: false });
    expect(warn).not.toHaveBeenCalled();
  });

  it('stops waiting at the limit and warns with the id', async () => {
    timers.setTimeout.mockResolvedValue(false);

    await expect(subjectUnderTest.run(never, { vacancy_id: 7 })).resolves.toBe(false);

    expect(warn).toHaveBeenCalledExactlyOnceWith({
      message: 'Job not added in time, it waits for Redis',
      wait_ms: 2000,
      vacancy_id: 7
    });
  });

  it('passes on a refusal of Redis within the limit', async () => {
    const refusal = new Error('OOM command not allowed');

    await expect(subjectUnderTest.run(async () => Promise.reject(refusal), { vacancy_id: 7 })).rejects.toBe(refusal);
  });

  it('warns about a refusal that comes after the limit, nobody waits for it', async () => {
    const refusal = new Error('Connection is closed.');
    const adding = Promise.withResolvers<undefined>();

    timers.setTimeout.mockResolvedValue(false);

    await subjectUnderTest.run(async () => adding.promise, { source_id: 3 });
    adding.reject(refusal);

    await vi.waitFor(() => {
      expect(warn).toHaveBeenLastCalledWith({ message: 'Job that waited for Redis was not added', err: refusal, source_id: 3 });
    });
  });
});
