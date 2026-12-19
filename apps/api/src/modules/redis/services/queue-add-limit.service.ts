import { setTimeout } from 'node:timers/promises';

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';

/**
 * Keeps an action of the owner — a press in the web or in Telegram — from waiting for a Redis that is gone: BullMQ
 * holds a job it cannot add until Redis is back, however long that takes. A worker does want that wait, so only the
 * calls an owner waits for go through here
 */
@Injectable()
export class QueueAddLimitService {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(QueueAddLimitService.name);

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(private readonly configService: ConfigService<IEnv, true>) {}

  /**
   * Wait for a job to be added at most `QUEUE_ADD_TIMEOUT_MS`. Past the limit the job is not dropped: the process adds
   * it once Redis is back
   *
   * @param {() => Promise<void>} add
   * @param {Readonly<Record<string, number>>} fields Ids the warning carries, snake_case
   *
   * @throws {Error} If Redis refuses the job within the limit
   *
   * @returns {Promise<boolean>} Whether the job was added in time
   */
  async run(add: () => Promise<void>, fields: Readonly<Record<string, number>>): Promise<boolean> {
    const waitMs = this.configService.get('QUEUE_ADD_TIMEOUT_MS', { infer: true });
    const adding = add();
    const added = await Promise.race([adding.then(() => true), setTimeout(waitMs, false, { ref: false })]);

    if (!added) {
      this.logger.warn({ message: 'Job not added in time, it waits for Redis', wait_ms: waitMs, ...fields });
      adding.catch((error: unknown) => {
        this.logger.warn({ message: 'Job that waited for Redis was not added', err: error, ...fields });
      });
    }

    return added;
  }
}
