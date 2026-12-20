import type { QueueNameEnum } from '@job-agent/shared';

import type { QUEUE_STATES } from '../constants/queue-states.constants.js';

/**
 * A queue now
 */
export interface IQueueState {
  /**
   * Queue
   *
   * @var {QueueNameEnum}
   */
  readonly queue: QueueNameEnum;

  /**
   * Jobs by state; undefined when the queue could not be read
   *
   * @var {Readonly<Record<string, number>> | undefined}
   */
  readonly counts?: Readonly<Record<(typeof QUEUE_STATES)[number], number>>;

  /**
   * How long the oldest job ready to run has waited, zero when none waits; undefined when the queue could not be read
   *
   * @var {number | undefined}
   */
  readonly oldestReadyMs?: number;
}
