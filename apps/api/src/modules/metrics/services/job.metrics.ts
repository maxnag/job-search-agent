import { WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import type { Counter, Histogram } from '@opentelemetry/api';
import type { Job, Worker } from 'bullmq';

import { QUEUE_NAMES } from '@job-agent/shared';

import { MetricsService } from './metrics.service.js';

/**
 * How an attempt of a job ended: `retried` — failed with attempts left, `failed` — given up
 *
 * @type {readonly string[]}
 */
const OUTCOMES = ['completed', 'retried', 'failed'] as const;

/**
 * Upper bounds of the duration buckets in seconds: a card is sent in a moment, a scan may take half an hour
 *
 * @type {number[]}
 */
const DURATION_BUCKETS = [0.1, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600, 1800];

/**
 * Milliseconds in a second — the unit of time in Prometheus
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * Number and duration of the attempts of jobs, from the events of every worker of the process
 */
@Injectable()
export class JobMetrics implements OnApplicationBootstrap {
  /**
   * Attempts by queue and outcome
   *
   * @var {Counter}
   */
  private readonly attempts: Counter;

  /**
   * Duration of an attempt by queue, job and outcome
   *
   * @var {Histogram}
   */
  private readonly duration: Histogram;

  /**
   * @param {MetricsService} metricsService
   * @param {DiscoveryService} discoveryService
   */
  constructor(
    metricsService: MetricsService,
    private readonly discoveryService: DiscoveryService
  ) {
    this.attempts = metricsService.meter.createCounter('job_agent.job.attempts', { description: 'Ended attempts of jobs' });
    this.duration = metricsService.meter.createHistogram('job_agent.job.duration', {
      description: 'Duration of an attempt of a job',
      unit: 's',
      advice: { explicitBucketBoundaries: DURATION_BUCKETS }
    });
  }

  /**
   * Listen to the workers — they exist by now. Every counter starts at zero: Prometheus sees no growth in a series
   * whose first value is already one, so the first failure would go unnoticed
   *
   * @returns {void}
   */
  onApplicationBootstrap(): void {
    for (const queue of QUEUE_NAMES) {
      OUTCOMES.forEach(outcome => {
        this.attempts.add(0, { queue, outcome });
      });
    }

    for (const { instance } of this.discoveryService.getProviders()) {
      if (instance instanceof WorkerHost) {
        this.listen(instance.worker as Worker);
      }
    }
  }

  /**
   * Record every ended attempt of a worker. A job without `finishedOn` after a failure goes on to its next attempt
   *
   * @param {Worker} worker
   *
   * @returns {void}
   */
  private listen(worker: Worker): void {
    worker.on('completed', job => {
      this.record(job, 'completed');
    });
    worker.on('failed', job => {
      if (job !== undefined) {
        this.record(job, job.finishedOn === undefined ? 'retried' : 'failed');
      }
    });
  }

  /**
   * Count an attempt and its duration
   *
   * @param {Job} job
   * @param {(typeof OUTCOMES)[number]} outcome
   *
   * @returns {void}
   */
  private record(job: Job, outcome: (typeof OUTCOMES)[number]): void {
    this.attempts.add(1, { queue: job.queueName, outcome });

    if (job.processedOn !== undefined) {
      const endedAt = job.finishedOn ?? Date.now();

      this.duration.record((endedAt - job.processedOn) / SECOND_MS, { queue: job.queueName, job_name: job.name, outcome });
    }
  }
}
