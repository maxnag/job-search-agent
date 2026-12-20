import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IOutOfFundsEntry } from '@job-agent/shared';

import { withTimeout } from '../../../common/helpers/with-timeout.helper.js';
import type { IEnv } from '../../../config/env.schema.js';
import { OutOfFundsService } from '../../billing/services/out-of-funds.service.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { LLMClient } from '../../llm/clients/l-l-m.client.js';
import type { ILLMHealth } from '../../llm/interfaces/l-l-m-client.interface.js';
import { RedisService } from '../../redis/services/redis.service.js';
import type { IHealthReport, IHealthStatus } from '../interfaces/health-report.interface.js';
import type { HealthStateType } from '../interfaces/health-state.interface.js';

/**
 * How long the answer about the LLM provider is kept — 1 minute: it is a request to the provider, and an open page asks
 * for the health twice a minute
 *
 * @type {number}
 */
const LLM_HEALTH_KEPT_MS = 60_000;

/**
 * Checks Postgres, Redis and the LLM provider, each within the health-check timeout
 */
@Injectable()
export class HealthService {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(HealthService.name);

  /**
   * The last check of the LLM provider and when it began
   *
   * @var {{ readonly startedAt: number, readonly health: Promise<ILLMHealth> } | undefined}
   */
  private llmCheck?: { readonly startedAt: number; readonly health: Promise<ILLMHealth> };

  /**
   * @param {DatabaseService} databaseService
   * @param {RedisService} redisService
   * @param {LLMClient} llmClient
   * @param {OutOfFundsService} outOfFundsService
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly redisService: RedisService,
    private readonly llmClient: LLMClient,
    private readonly outOfFundsService: OutOfFundsService,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Check every dependency; production shows only the status, the version and the uptime, development and test — the full report.
   * A failed check is logged in every mode, so the details stay in the logs
   *
   * @returns {Promise<IHealthStatus | IHealthReport>}
   */
  async check(): Promise<IHealthStatus | IHealthReport> {
    const report = await this.report();

    if (this.configService.get('NODE_ENV', { infer: true }) === 'production') {
      return { status: report.status, version: report.version, uptime_seconds: report.uptime_seconds, out_of_funds: report.out_of_funds };
    }

    return report;
  }

  /**
   * Check every dependency in parallel, whatever the mode — for the API itself, never for `/health` in production
   *
   * @returns {Promise<IHealthReport>}
   */
  async report(): Promise<IHealthReport> {
    const timeoutMs = this.configService.get('HEALTH_CHECK_TIMEOUT_MS', { infer: true });
    const [postgres, redis, llm, outOfFunds] = await Promise.all([
      this.probe('postgres', async () => this.databaseService.ping(), timeoutMs),
      this.probe('redis', async () => this.redisService.ping(), timeoutMs),
      this.llmHealth(timeoutMs),
      this.outOfFunds(timeoutMs)
    ]);

    if (!llm.up) {
      this.logger.warn({
        message: 'Health check failed',
        check: 'llm',
        provider: llm.provider,
        missing_models: llm.missingModels,
        missing_settings: llm.missingSettings,
        reason: llm.reason
      });
    }

    return {
      status: postgres === 'up' && redis === 'up' ? 'ok' : 'error',
      version: this.configService.get('APP_VERSION', { infer: true }),
      uptime_seconds: Math.floor(process.uptime()),
      out_of_funds: outOfFunds,
      checks: { postgres, redis, llm: llm.up ? 'up' : 'down' },
      llm: { provider: llm.provider, missing_models: llm.missingModels, missing_settings: llm.missingSettings }
    };
  }

  /**
   * Availability of the LLM provider, asked at most once per `LLM_HEALTH_KEPT_MS`
   *
   * @param {number} timeoutMs
   *
   * @returns {Promise<ILLMHealth>}
   */
  private async llmHealth(timeoutMs: number): Promise<ILLMHealth> {
    const now = Date.now();

    if (this.llmCheck === undefined || now - this.llmCheck.startedAt >= LLM_HEALTH_KEPT_MS) {
      this.llmCheck = { startedAt: now, health: this.llmClient.checkHealth(timeoutMs) };
    }

    return this.llmCheck.health;
  }

  /**
   * The paid APIs out of funds; nothing when Redis does not answer — the Redis check reports that
   *
   * @param {number} timeoutMs
   *
   * @returns {Promise<readonly IOutOfFundsEntry[]>}
   */
  private async outOfFunds(timeoutMs: number): Promise<readonly IOutOfFundsEntry[]> {
    try {
      return await withTimeout(async () => this.outOfFundsService.findAll(), timeoutMs);
    } catch {
      return [];
    }
  }

  /**
   * Run one check and turn its outcome into a state
   *
   * @param {string} name
   * @param {() => Promise<void>} operation
   * @param {number} timeoutMs
   *
   * @returns {Promise<HealthStateType>}
   */
  private async probe(name: string, operation: () => Promise<void>, timeoutMs: number): Promise<HealthStateType> {
    try {
      await withTimeout(operation, timeoutMs);

      return 'up';
    } catch (error) {
      this.logger.warn({ message: 'Health check failed', check: name, reason: error instanceof Error ? error.message : 'unknown' });

      return 'down';
    }
  }
}
