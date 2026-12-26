import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { getQueueToken } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobNameEnum, QueueNameEnum, SchedulerIdEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { SearchScheduler } from './search.scheduler.js';

describe('SearchScheduler (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SearchScheduler;
  let queue: DeepMocked<Queue>;

  /**
   * Build the scheduler with the given web search key
   *
   * @param {string | undefined} key
   * @param {string} [discoverCron]
   * @param {string} [checkCron]
   *
   * @returns {Promise<void>}
   */
  async function compile(key: string | undefined, discoverCron = '0 7 * * 1', checkCron = '0 10 * * *'): Promise<void> {
    moduleFixture = await Test.createTestingModule({
      providers: [
        SearchScheduler,
        { provide: getQueueToken(QueueNameEnum.SEARCH), useValue: queue },
        {
          provide: ConfigService,
          useValue: createConfigMock({
            SEARCH_INTERVAL_MS: 21_600_000,
            DISCOVER_CRON: discoverCron,
            CANDIDATE_CHECK_CRON: checkCron,
            BRAVE_SEARCH_API_KEY: key,
            QUIET_HOURS_START: 21,
            QUIET_HOURS_END: 7
          })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(SearchScheduler);
  }

  beforeEach(async () => {
    queue = createMock<Queue>();
    await compile(undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('schedules the scans of all sources every configured number of hours from the end of the quiet hours', async () => {
    subjectUnderTest.onApplicationBootstrap();

    await vi.waitFor(() => {
      expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
        SchedulerIdEnum.SCAN_SOURCES,
        { pattern: '0 7,13,19 * * *', tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
        { name: JobNameEnum.SCAN_SOURCES }
      );
    });
  });

  it('logs a failed schedule instead of crashing the start', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    queue.upsertJobScheduler.mockRejectedValue(new Error('Redis down'));
    subjectUnderTest.onApplicationBootstrap();

    await vi.waitFor(() => {
      expect(error).toHaveBeenCalledWith('Source scans not scheduled: Redis down', expect.any(String));
    });
  });

  describe('the discovery', () => {
    it('is scheduled by its cron when the web search has a key', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      await moduleFixture.close();
      await compile('test-key');
      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
          SchedulerIdEnum.DISCOVER_SOURCES,
          { pattern: '0 7 * * 1', tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
          { name: JobNameEnum.DISCOVER_SOURCES }
        );
      });
      expect(log).toHaveBeenCalledWith({ message: 'Discovery scheduled', cron: '0 7 * * 1' });
      expect(queue.removeJobScheduler).not.toHaveBeenCalled();
    });

    it('keeps the cron of the owner in the quiet hours, with a warning naming those hours', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      await moduleFixture.close();
      await compile('test-key', '0 6,9,22 * * 1');
      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(warn).toHaveBeenCalledWith({ message: 'Discovery runs in the quiet hours', cron: '0 6,9,22 * * 1', hours: [6, 22] });
      });
      expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
        SchedulerIdEnum.DISCOVER_SOURCES,
        expect.objectContaining({ pattern: '0 6,9,22 * * 1' }),
        { name: JobNameEnum.DISCOVER_SOURCES }
      );
    });

    it('warns of nothing for a cron of the day', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      await moduleFixture.close();
      await compile('test-key');
      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(log).toHaveBeenCalledWith({ message: 'Discovery scheduled', cron: '0 7 * * 1' });
      });
      expect(warn).not.toHaveBeenCalled();
    });

    it('is unscheduled with one warning when the web search has no key', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(queue.removeJobScheduler).toHaveBeenCalledWith(SchedulerIdEnum.DISCOVER_SOURCES);
      });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith({ message: 'Discovery not scheduled: BRAVE_SEARCH_API_KEY is not set' });
      expect(queue.upsertJobScheduler).not.toHaveBeenCalledWith(SchedulerIdEnum.DISCOVER_SOURCES, expect.anything(), expect.anything());
    });

    it('logs a failed schedule instead of crashing the start', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      queue.removeJobScheduler.mockRejectedValue(new Error('Redis down'));
      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(error).toHaveBeenCalledWith('Discovery not scheduled: Redis down', expect.any(String));
      });
    });
  });

  describe('the check of the known boards', () => {
    it('is scheduled by its cron without a key of the web search', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(log).toHaveBeenCalledWith({ message: 'Candidate check scheduled', cron: '0 10 * * *' });
      });
      expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
        SchedulerIdEnum.CHECK_CANDIDATES,
        { pattern: '0 10 * * *', tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
        { name: JobNameEnum.CHECK_CANDIDATES }
      );
    });

    it('warns of a cron in the quiet hours and keeps it', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      await moduleFixture.close();
      await compile('test-key', '0 7 * * 1', '0 5 * * *');
      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(warn).toHaveBeenCalledWith({ message: 'Candidate check runs in the quiet hours', cron: '0 5 * * *', hours: [5] });
      });
    });

    it('logs a failed schedule instead of crashing the start', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      queue.upsertJobScheduler.mockRejectedValue(new Error('Redis down'));
      subjectUnderTest.onApplicationBootstrap();

      await vi.waitFor(() => {
        expect(error).toHaveBeenCalledWith('Candidate check not scheduled: Redis down', expect.any(String));
      });
    });
  });
});
