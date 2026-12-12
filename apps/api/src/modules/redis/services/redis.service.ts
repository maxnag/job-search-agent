import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

import type { IEnv } from '../../../config/env.schema.js';

/**
 * Status of an ioredis connection that answers
 *
 * @type {string}
 */
const REDIS_READY = 'ready';

/**
 * Redis client of the application itself (health checks, the state of the web UI);
 * BullMQ opens its own connections from the same settings
 */
@Injectable()
export class RedisService implements OnApplicationShutdown {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(RedisService.name);

  /**
   * ioredis client
   *
   * @var {Redis}
   */
  private readonly client: Redis;

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(private readonly configService: ConfigService<IEnv, true>) {
    this.client = new Redis({
      host: this.configService.get('REDIS_HOST', { infer: true }),
      port: this.configService.get('REDIS_PORT', { infer: true }),
      connectTimeout: this.configService.get('HEALTH_CHECK_TIMEOUT_MS', { infer: true }),
      maxRetriesPerRequest: 1
    });

    this.client.on('error', (error: Error) => {
      this.logger.warn({ message: 'Redis connection error', error: error.message });
    });
  }

  /**
   * Send `PING` to prove Redis answers
   *
   * @returns {Promise<void>}
   */
  async ping(): Promise<void> {
    await this.client.ping();
  }

  /**
   * Redis answers on the connection now
   *
   * @returns {boolean}
   */
  isConnected(): boolean {
    return this.client.status === REDIS_READY;
  }

  /**
   * Every field of a hash; an empty object for a key that does not exist
   *
   * @param {string} key
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<Record<string, string>>}
   */
  async hashGetAll(key: string): Promise<Record<string, string>> {
    return this.client.hgetall(key);
  }

  /**
   * Set one field of a hash
   *
   * @param {string} key
   * @param {string} field
   * @param {string} value
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<void>}
   */
  async hashSet(key: string, field: string, value: string): Promise<void> {
    await this.client.hset(key, field, value);
  }

  /**
   * Set one field of a hash unless it is there already
   *
   * @param {string} key
   * @param {string} field
   * @param {string} value
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<boolean>} True when this call set the field
   */
  async hashSetIfAbsent(key: string, field: string, value: string): Promise<boolean> {
    return (await this.client.hsetnx(key, field, value)) === 1;
  }

  /**
   * Remove one field of a hash
   *
   * @param {string} key
   * @param {string} field
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<boolean>} True when the field was there
   */
  async hashDelete(key: string, field: string): Promise<boolean> {
    return (await this.client.hdel(key, field)) === 1;
  }

  /**
   * Close the connection: politely while Redis answers; a connection to a Redis that is gone is dropped — `QUIT` would
   * wait for it, and its reconnecting would keep the process alive
   *
   * @returns {Promise<void>}
   */
  async onApplicationShutdown(): Promise<void> {
    if (!this.isConnected()) {
      this.client.disconnect();

      return;
    }

    await this.client.quit();
  }
}
