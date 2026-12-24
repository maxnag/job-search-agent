import { Injectable, Logger } from '@nestjs/common';

import {
  type ISystem,
  type ISystemLLMSpend,
  type ISystemMachine,
  type ISystemQueue,
  type ISystemSlowQueries,
  type ISystemUsage,
  SLOW_QUERY_MEAN_MS,
  SystemServiceEnum,
  SystemServiceStateEnum
} from '@job-agent/shared';

import { withTimeout } from '../../../common/helpers/with-timeout.helper.js';
import type { HealthStateType } from '../../health/interfaces/health-state.interface.js';
import { HealthService } from '../../health/services/health.service.js';
import type { ILLMModelSteps } from '../../llm/interfaces/l-l-m-step-settings.interface.js';
import { LLMSettingsService } from '../../llm/services/l-l-m-settings.service.js';
import type { IResourceUsage } from '../../metrics/interfaces/resource-usage.interface.js';
import { HostResourceService } from '../../metrics/services/host-resource.service.js';
import { QueueStateService } from '../../metrics/services/queue-state.service.js';
import { localTimeZone } from '../../queues/helpers/day-schedule.helper.js';
import { llmSpend, llmSpendStart } from '../helpers/llm-spend.helper.js';
import { LLMSpendRepository } from '../repositories/l-l-m-spend.repository.js';
import { SlowQueryRepository } from '../repositories/slow-query.repository.js';
import { SystemChartsService } from './system-charts.service.js';

/**
 * Longest a part read from Postgres may take — 3 seconds: a Postgres that is gone must not hold the rest of the page
 *
 * @type {number}
 */
const DATABASE_TIMEOUT_MS = 3000;

/**
 * Most slow queries shown
 *
 * @type {number}
 */
const SLOW_QUERIES = 10;

/**
 * State of a dependency as the page shows it
 *
 * @param {HealthStateType} state
 *
 * @returns {SystemServiceStateEnum}
 */
function stateOf(state: HealthStateType): SystemServiceStateEnum {
  return state === 'up' ? SystemServiceStateEnum.UP : SystemServiceStateEnum.DOWN;
}

/**
 * The state of the agent now. Every part is read on its own: one that fails is null and the rest stays
 */
@Injectable()
export class SystemAPIService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SystemAPIService.name);

  /**
   * @param {HealthService} healthService
   * @param {QueueStateService} queueStateService
   * @param {HostResourceService} hostResourceService
   * @param {LLMSettingsService} llmSettingsService
   * @param {LLMSpendRepository} llmSpendRepository
   * @param {SlowQueryRepository} slowQueryRepository
   * @param {SystemChartsService} systemChartsService
   */
  constructor(
    private readonly healthService: HealthService,
    private readonly queueStateService: QueueStateService,
    private readonly hostResourceService: HostResourceService,
    private readonly llmSettingsService: LLMSettingsService,
    private readonly llmSpendRepository: LLMSpendRepository,
    private readonly slowQueryRepository: SlowQueryRepository,
    private readonly systemChartsService: SystemChartsService
  ) {}

  /**
   * Services, queues, spend, slow queries and machines
   *
   * @returns {Promise<ISystem>}
   */
  async find(): Promise<ISystem> {
    const [health, models, queues, spend, slowQueries, mac, { state: prometheus, docker }] = await Promise.all([
      this.healthService.report(),
      this.models(),
      this.queues(),
      this.spend(),
      this.slowQueries(),
      this.mac(),
      this.systemChartsService.findDocker()
    ]);

    return {
      version: health.version,
      uptime_seconds: health.uptime_seconds,
      llm_provider: health.llm.provider,
      llm_models: models?.map(({ model, steps }) => ({ model, steps, is_missing: health.llm.missing_models.includes(model) })) ?? null,
      services: [
        { service: SystemServiceEnum.API, state: SystemServiceStateEnum.UP },
        { service: SystemServiceEnum.POSTGRES, state: stateOf(health.checks.postgres) },
        { service: SystemServiceEnum.REDIS, state: stateOf(health.checks.redis) },
        { service: SystemServiceEnum.LLM, state: stateOf(health.checks.llm) },
        { service: SystemServiceEnum.PROMETHEUS, state: prometheus }
      ],
      queues,
      llm_spend: spend,
      slow_queries: slowQueries,
      mac,
      docker
    };
  }

  /**
   * Models of the LLM with their steps; null when Postgres does not answer
   *
   * @returns {Promise<ILLMModelSteps[] | null>}
   */
  private async models(): Promise<ILLMModelSteps[] | null> {
    return this.orNull('llm_models', async () => withTimeout(async () => this.llmSettingsService.findModels(), DATABASE_TIMEOUT_MS));
  }

  /**
   * Every queue; null as soon as one cannot be read — they live in one Redis
   *
   * @returns {Promise<ISystemQueue[] | null>}
   */
  private async queues(): Promise<ISystemQueue[] | null> {
    const queues = (await this.queueStateService.readAll()).map(({ queue, counts, oldestReadyMs }) =>
      counts === undefined || oldestReadyMs === undefined
        ? undefined
        : {
            queue,
            ready: counts.waiting + counts.prioritized,
            active: counts.active,
            delayed: counts.delayed,
            failed: counts.failed,
            oldest_ready_ms: oldestReadyMs
          }
    );
    const read = queues.filter(queue => queue !== undefined);

    return read.length === queues.length ? read : null;
  }

  /**
   * Spend on the LLM; null when Postgres does not answer
   *
   * @returns {Promise<ISystemLLMSpend | null>}
   */
  private async spend(): Promise<ISystemLLMSpend | null> {
    const now = new Date();

    return this.orNull('llm_spend', async () => {
      const rows = await withTimeout(
        async () => this.llmSpendRepository.findByDay(llmSpendStart(now), localTimeZone()),
        DATABASE_TIMEOUT_MS
      );

      return llmSpend(rows, now);
    });
  }

  /**
   * The slow queries, the slowest first; null when Postgres does not answer or keeps no statistics
   *
   * @returns {Promise<ISystemSlowQueries | null>}
   */
  private async slowQueries(): Promise<ISystemSlowQueries | null> {
    return this.orNull('slow_queries', async () => {
      const [since, rows] = await withTimeout(
        async () =>
          Promise.all([this.slowQueryRepository.findStart(), this.slowQueryRepository.findSlowest(SLOW_QUERIES, SLOW_QUERY_MEAN_MS)]),
        DATABASE_TIMEOUT_MS
      );

      return {
        since: since.toISOString(),
        queries: rows.map(({ query, calls, meanMs, maxMs, totalMs }) => ({
          query,
          calls,
          mean_ms: meanMs,
          max_ms: maxMs,
          total_ms: totalMs
        }))
      };
    });
  }

  /**
   * Memory and disk of the machine the API runs on
   *
   * @returns {Promise<ISystemMachine>}
   */
  private async mac(): Promise<ISystemMachine> {
    const usage = async (part: string, read: () => Promise<IResourceUsage>): Promise<ISystemUsage | null> =>
      this.orNull(part, async () => {
        const { used, available } = await read();

        return { used_bytes: used, total_bytes: used + available };
      });
    const [memory, disk] = await Promise.all([
      usage('memory', async () => this.hostResourceService.readMemory()),
      usage('disk', async () => this.hostResourceService.readDisk())
    ]);

    return { memory, disk };
  }

  /**
   * Read a part of the page; one that fails is a warning and null
   *
   * @param {string} part
   * @param {() => Promise<T>} read
   *
   * @template T
   *
   * @returns {Promise<T | null>}
   */
  private async orNull<T>(part: string, read: () => Promise<T>): Promise<T | null> {
    try {
      return await read();
    } catch (error) {
      this.logger.warn({ message: 'Part of the system page not read', part, err: error });

      return null;
    }
  }
}
