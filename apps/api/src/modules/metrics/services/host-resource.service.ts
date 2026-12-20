import { statfs } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mem } from 'systeminformation';

import type { IEnv } from '../../../config/env.schema.js';
import type { IResourceUsage } from '../interfaces/resource-usage.interface.js';

/**
 * Reads the memory and the disk of the machine the API runs on
 */
@Injectable()
export class HostResourceService {
  /**
   * A folder on the disk of the databases: theirs, or the working folder when theirs is inside the repository
   *
   * @var {string}
   */
  private readonly diskPath: string;

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(configService: ConfigService<IEnv, true>) {
    const dataDirectory = configService.get('DOCKER_DATA_DIRECTORY', { infer: true });

    this.diskPath = dataDirectory !== undefined && isAbsolute(dataDirectory) ? dataDirectory : process.cwd();
  }

  /**
   * Memory an application can get and the rest. The file cache counts as available: macOS fills the free memory with it
   *
   * @throws {Error} If the system does not tell
   *
   * @returns {Promise<IResourceUsage>}
   */
  async readMemory(): Promise<IResourceUsage> {
    const { total, available } = await mem();

    return { available, used: total - available };
  }

  /**
   * Space a user can take on the disk of the databases and the rest
   *
   * @throws {Error} If the folder cannot be read
   *
   * @returns {Promise<IResourceUsage>}
   */
  async readDisk(): Promise<IResourceUsage> {
    const { blocks, bavail, bsize } = await statfs(this.diskPath);

    return { available: bavail * bsize, used: (blocks - bavail) * bsize };
  }
}
