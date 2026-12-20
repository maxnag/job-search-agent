import { Injectable, type OnModuleInit } from '@nestjs/common';

import { QUEUE_STATES } from '../constants/queue-states.constants.js';
import { MetricsService } from './metrics.service.js';
import { QueueStateService } from './queue-state.service.js';

/**
 * Milliseconds in a second — the unit of time in Prometheus
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * Depth of every queue and how long its oldest ready job has waited
 */
@Injectable()
export class QueueMetrics implements OnModuleInit {
  /**
   * @param {MetricsService} metricsService
   * @param {QueueStateService} queueStateService
   */
  constructor(
    private readonly metricsService: MetricsService,
    private readonly queueStateService: QueueStateService
  ) {}

  /**
   * Create the instruments; their values are read at every sending. A queue that could not be read is observed as
   * `NaN`, a gap in the charts: the SDK would otherwise send the last values again and again, and a queue that nobody
   * can read would look healthy
   *
   * @returns {void}
   */
  onModuleInit(): void {
    const { meter } = this.metricsService;
    const depth = meter.createObservableGauge('job_agent.queue.jobs', { description: 'Jobs of a queue by state' });
    const oldest = meter.createObservableGauge('job_agent.queue.oldest_ready_age', {
      description: 'How long the oldest job ready to run has waited',
      unit: 's'
    });

    meter.addBatchObservableCallback(
      async result => {
        for (const { queue, counts, oldestReadyMs } of await this.queueStateService.readAll()) {
          QUEUE_STATES.forEach(state => {
            result.observe(depth, counts?.[state] ?? Number.NaN, { queue, state });
          });
          result.observe(oldest, (oldestReadyMs ?? Number.NaN) / SECOND_MS, { queue });
        }
      },
      [depth, oldest]
    );
  }
}
