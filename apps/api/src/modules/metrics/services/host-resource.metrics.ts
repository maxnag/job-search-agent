import { statfs } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ObservableResult } from '@opentelemetry/api';
import { mem } from 'systeminformation';

import type { IEnv } from '../../../config/env.schema.js';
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
 * Free and taken part of a resource in bytes
 */
interface IResourceUsage {
  /**
   * What can still be taken
   *
   * @var {number}
   */
  readonly available: number;

  /**
   * What is taken
   *
   * @var {number}
   */
  readonly used: number;
}

/**
 * Memory and disk of the machine. The memory is what an application can get, the file cache included: macOS fills the
 * free memory with it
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
   * A folder on the disk of the databases: theirs, or the working folder when theirs is inside the repository
   *
   * @var {string}
   */
  private readonly diskPath: string;

  /**
   * @param {MetricsService} metricsService
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly metricsService: MetricsService,
    configService: ConfigService<IEnv, true>
  ) {
    const dataDirectory = configService.get('DOCKER_DATA_DIRECTORY', { infer: true });

    this.diskPath = dataDirectory !== undefined && isAbsolute(dataDirectory) ? dataDirectory : process.cwd();
  }

  /**
   * Create the instruments; their values are read at every sending
   *
   * @returns {void}
   */
  onModuleInit(): void {
    const { meter } = this.metricsService;

    meter
      .createObservableGauge('system.memory.usage', { description: 'Memory of the machine by state', unit: 'By' })
      .addCallback(async result => this.observe(result, MEMORY_STATE, async () => this.readMemory()));
    meter
      .createObservableGauge('system.filesystem.usage', { description: 'Disk of the databases by state', unit: 'By' })
      .addCallback(async result => this.observe(result, DISK_STATE, async () => this.readDisk()));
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

  /**
   * Memory an application can get and the rest
   *
   * @returns {Promise<IResourceUsage>}
   */
  private async readMemory(): Promise<IResourceUsage> {
    const { total, available } = await mem();

    return { available, used: total - available };
  }

  /**
   * Disk space a user can take and the rest
   *
   * @returns {Promise<IResourceUsage>}
   */
  private async readDisk(): Promise<IResourceUsage> {
    const { blocks, bavail, bsize } = await statfs(this.diskPath);

    return { available: bavail * bsize, used: (blocks - bavail) * bsize };
  }
}
