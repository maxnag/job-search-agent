import { Injectable, Logger } from '@nestjs/common';

import { DISCOVERY_NEXT_STEP_FIELD, DISCOVERY_REDIS_KEY } from '@job-agent/shared';

import { RedisService } from '../../redis/services/redis.service.js';

/**
 * Remembers where the discovery stopped in its list of searches, so the next run goes on from there
 */
@Injectable()
export class DiscoveryPositionService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(DiscoveryPositionService.name);

  /**
   * @param {RedisService} redisService
   */
  constructor(private readonly redisService: RedisService) {}

  /**
   * Index of the search the next run starts from; 0 when nothing usable is stored
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<number>}
   */
  async read(): Promise<number> {
    const fields = await this.redisService.hashGetAll(DISCOVERY_REDIS_KEY);
    const stored = +(fields[DISCOVERY_NEXT_STEP_FIELD] ?? 0);

    return Number.isSafeInteger(stored) && stored > 0 ? stored : 0;
  }

  /**
   * Remember where the next run starts. A failure is only logged: the run is done, and failing it would have the paid
   * searches sent again
   *
   * @param {number} step
   *
   * @returns {Promise<void>}
   */
  async store(step: number): Promise<void> {
    try {
      await this.redisService.hashSet(DISCOVERY_REDIS_KEY, DISCOVERY_NEXT_STEP_FIELD, `${step}`);
    } catch (error) {
      this.logger.warn({ message: 'Discovery position not stored', reason: (error as Error).message });
    }
  }
}
