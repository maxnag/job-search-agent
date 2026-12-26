import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';

import { JobNameEnum, SchedulerIdEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { HOUR_MS } from '../../queues/constants/day.constants.js';
import { cronHours, everyHoursPattern, isQuietHour, localTimeZone, quietHoursOf } from '../../queues/helpers/day-schedule.helper.js';

/**
 * Keeps the Job Schedulers of the `search` queue: the scan of the sources every `SEARCH_INTERVAL_MS` outside the
 * quiet hours, the first of the day at their end, the discovery of company boards on the `DISCOVER_CRON` schedule, removed
 * while `BRAVE_SEARCH_API_KEY` is not set, and the check of the known boards on `CANDIDATE_CHECK_CRON`. The last two are
 * the owner's own, only warned about when they fall into the quiet hours. Cron schedules them all, so neither their
 * creation nor a restart runs them at once
 */
@Injectable()
export class SearchScheduler implements OnApplicationBootstrap {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SearchScheduler.name);

  /**
   * @param {Queue} searchQueue
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    @InjectQueue('search') private readonly searchQueue: Queue,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Create or update the scheduler without holding up the start — an unreachable Redis is reported, not fatal
   *
   * @returns {void}
   */
  onApplicationBootstrap(): void {
    void this.schedule();
  }

  /**
   * Upsert the schedulers; the intervals follow the environment on every start
   *
   * @returns {Promise<void>}
   */
  private async schedule(): Promise<void> {
    await this.scheduleScans();
    await this.scheduleDiscovery();
    await this.scheduleCandidateCheck();
  }

  /**
   * Upsert the scheduler of the source scans
   *
   * @returns {Promise<void>}
   */
  private async scheduleScans(): Promise<void> {
    const hours = this.configService.get('SEARCH_INTERVAL_MS', { infer: true }) / HOUR_MS;

    try {
      const pattern = everyHoursPattern(hours, quietHoursOf(this.configService));

      await this.searchQueue.upsertJobScheduler(
        SchedulerIdEnum.SCAN_SOURCES,
        { pattern, tz: localTimeZone() },
        { name: JobNameEnum.SCAN_SOURCES }
      );

      this.logger.log({ message: 'Source scans scheduled', every_hours: hours, cron: pattern });
    } catch (error) {
      this.logger.error(`Source scans not scheduled: ${(error as Error).message}`, (error as Error).stack);
    }
  }

  /**
   * Warn when a schedule of the owner runs in the quiet hours — it stays as they set it
   *
   * @param {string} subject What runs, for the message
   * @param {string} pattern
   *
   * @returns {void}
   */
  private warnQuietHours(subject: string, pattern: string): void {
    const quiet = quietHoursOf(this.configService);
    const quietHours = cronHours(pattern)?.filter(hour => isQuietHour(hour, quiet)) ?? [];

    if (quietHours.length > 0) {
      this.logger.warn({ message: `${subject} runs in the quiet hours`, cron: pattern, hours: quietHours });
    }
  }

  /**
   * Upsert the scheduler of the discovery, or remove it when the web search has no key
   *
   * @returns {Promise<void>}
   */
  private async scheduleDiscovery(): Promise<void> {
    const pattern = this.configService.get('DISCOVER_CRON', { infer: true });

    try {
      if (!this.configService.get('BRAVE_SEARCH_API_KEY', { infer: true })) {
        await this.searchQueue.removeJobScheduler(SchedulerIdEnum.DISCOVER_SOURCES);
        this.logger.warn({ message: 'Discovery not scheduled: BRAVE_SEARCH_API_KEY is not set' });

        return;
      }

      await this.searchQueue.upsertJobScheduler(
        SchedulerIdEnum.DISCOVER_SOURCES,
        { pattern, tz: localTimeZone() },
        { name: JobNameEnum.DISCOVER_SOURCES }
      );

      this.logger.log({ message: 'Discovery scheduled', cron: pattern });
      this.warnQuietHours('Discovery', pattern);
    } catch (error) {
      this.logger.error(`Discovery not scheduled: ${(error as Error).message}`, (error as Error).stack);
    }
  }

  /**
   * Upsert the scheduler of the check of the known boards
   *
   * @returns {Promise<void>}
   */
  private async scheduleCandidateCheck(): Promise<void> {
    const pattern = this.configService.get('CANDIDATE_CHECK_CRON', { infer: true });

    try {
      await this.searchQueue.upsertJobScheduler(
        SchedulerIdEnum.CHECK_CANDIDATES,
        { pattern, tz: localTimeZone() },
        { name: JobNameEnum.CHECK_CANDIDATES }
      );

      this.logger.log({ message: 'Candidate check scheduled', cron: pattern });
      this.warnQuietHours('Candidate check', pattern);
    } catch (error) {
      this.logger.error(`Candidate check not scheduled: ${(error as Error).message}`, (error as Error).stack);
    }
  }
}
