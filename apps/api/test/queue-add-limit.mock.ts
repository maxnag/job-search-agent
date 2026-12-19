import { type DeepMocked, createMock } from '@golevelup/ts-vitest';

import { QueueAddLimitService } from '../src/modules/redis/services/queue-add-limit.service.js';

/**
 * A `QueueAddLimitService` of a Redis that answers: the job is added and waited for
 *
 * @returns {DeepMocked<QueueAddLimitService>}
 */
export function createQueueAddLimitMock(): DeepMocked<QueueAddLimitService> {
  const queueAddLimit = createMock<QueueAddLimitService>();

  queueAddLimit.run.mockImplementation(async add => {
    await add();

    return true;
  });

  return queueAddLimit;
}

/**
 * Make the mock behave as when Redis is gone: the job is handed over, the limit passes, nobody waits for it
 *
 * @param {DeepMocked<QueueAddLimitService>} queueAddLimit
 *
 * @returns {void}
 */
export function passQueueAddLimit(queueAddLimit: DeepMocked<QueueAddLimitService>): void {
  queueAddLimit.run.mockImplementation(async add => {
    void add();

    return Promise.resolve(false);
  });
}
