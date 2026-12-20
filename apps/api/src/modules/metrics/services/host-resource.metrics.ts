import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { ObservableResult } from '@opentelemetry/api';

import type { IResourceUsage } from '../interfaces/resource-usage.interface.js';
import { HostResourceService } from './host-resource.service.js';
import { MetricsService } from './metrics.service.js';

/**
 * Label of the memory state, the name OpenTelemetry gives it
 *
 * @type {string}
 */
const MEMORY_STATE = 'system.memory.state';

/**
 * Label of the disk state, the name OpenTelemetry gives it
 *
 * @type {string}
 */
const DISK_STATE = 'system.filesystem.state';

/**
 * Memory and disk of the machine
 */
@Injectable()
export class HostResourceMetrics implements OnModuleInit {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(HostResourceMetrics.name);

  /**
   * @param {MetricsService} metricsService
   * @param {HostResourceService} hostResourceService
   */
  constructor(
    private readonly metricsService: MetricsService,
    private readonly hostResourceService: HostResourceService
  ) {}

  /**
   * Create the instruments; their values are read at every sending
   *
   * @returns {void}
   */
  onModuleInit(): void {
    const { meter } = this.metricsService;

    meter
      .createObservableGauge('system.memory.usage', { description: 'Memory of the machine by state', unit: 'By' })
      .addCallback(async result => this.observe(result, MEMORY_STATE, async () => this.hostResourceService.readMemory()));
    meter
      .createObservableGauge('system.filesystem.usage', { description: 'Disk of the databases by state', unit: 'By' })
      .addCallback(async result => this.observe(result, DISK_STATE, async () => this.hostResourceService.readDisk()));
  }

  /**
   * Read a resource and observe its parts. A failed reading is `NaN`, a gap in the chart: the SDK would otherwise send
   * the last values again and again
   *
   * @param {ObservableResult} result
   * @param {string} label
   * @param {() => Promise<IResourceUsage>} read
   *
   * @returns {Promise<void>}
   */
  private async observe(result: ObservableResult, label: string, read: () => Promise<IResourceUsage>): Promise<void> {
    let usage: IResourceUsage = { available: Number.NaN, used: Number.NaN };

    try {
      usage = await read();
    } catch (error) {
      this.logger.debug({ message: 'Resource not measured', resource: label, reason: error instanceof Error ? error.message : 'unknown' });
    }

    result.observe(usage.available, { [label]: 'available' });
    result.observe(usage.used, { [label]: 'used' });
  }
}
