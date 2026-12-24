import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LLMProviderEnum, LLMStepEnum, QueueNameEnum, SystemServiceStateEnum } from '@job-agent/shared';

import { HealthService } from '../../health/services/health.service.js';
import { LLMSettingsService } from '../../llm/services/l-l-m-settings.service.js';
import { HostResourceService } from '../../metrics/services/host-resource.service.js';
import { QueueStateService } from '../../metrics/services/queue-state.service.js';
import { LLMSpendRepository } from '../repositories/l-l-m-spend.repository.js';
import { SlowQueryRepository } from '../repositories/slow-query.repository.js';
import { SystemAPIService } from './system-a-p-i.service.js';
import { SystemChartsService } from './system-charts.service.js';

const COUNTS = { waiting: 2, prioritized: 1, active: 1, delayed: 3, failed: 4 };

describe('SystemAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SystemAPIService;
  let health: DeepMocked<HealthService>;
  let queues: DeepMocked<QueueStateService>;
  let host: DeepMocked<HostResourceService>;
  let settings: DeepMocked<LLMSettingsService>;
  let spend: DeepMocked<LLMSpendRepository>;
  let slowQueries: DeepMocked<SlowQueryRepository>;
  let charts: DeepMocked<SystemChartsService>;
  let warn: MockInstance<Logger['warn']>;

  beforeEach(async () => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    health = createMock<HealthService>();
    queues = createMock<QueueStateService>();
    host = createMock<HostResourceService>();
    settings = createMock<LLMSettingsService>();
    spend = createMock<LLMSpendRepository>();
    slowQueries = createMock<SlowQueryRepository>();
    charts = createMock<SystemChartsService>();
    health.report.mockResolvedValue({
      status: 'ok',
      version: '1.2.3',
      uptime_seconds: 60,
      out_of_funds: [],
      checks: { postgres: 'up', redis: 'up', llm: 'down' },
      llm: { provider: LLMProviderEnum.ANTHROPIC, missing_models: [], missing_settings: [] }
    });
    queues.readAll.mockResolvedValue([{ queue: QueueNameEnum.SEARCH, counts: COUNTS, oldestReadyMs: 5000 }]);
    host.readMemory.mockResolvedValue({ used: 44, available: 20 });
    host.readDisk.mockResolvedValue({ used: 400, available: 600 });
    settings.findModels.mockResolvedValue([{ model: 'claude-haiku-5-5', steps: [LLMStepEnum.MAIL] }]);
    spend.findByDay.mockResolvedValue([]);
    slowQueries.findStart.mockResolvedValue(new Date('2026-12-19T06:00:00Z'));
    slowQueries.findSlowest.mockResolvedValue([{ query: 'select $1', calls: 2, meanMs: 120, maxMs: 200, totalMs: 240 }]);
    charts.findDocker.mockResolvedValue({ state: SystemServiceStateEnum.OFF, docker: null });
    moduleFixture = await Test.createTestingModule({
      providers: [
        SystemAPIService,
        { provide: HealthService, useValue: health },
        { provide: QueueStateService, useValue: queues },
        { provide: HostResourceService, useValue: host },
        { provide: LLMSettingsService, useValue: settings },
        { provide: LLMSpendRepository, useValue: spend },
        { provide: SlowQueryRepository, useValue: slowQueries },
        { provide: SystemChartsService, useValue: charts }
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(SystemAPIService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('puts the services, the queues, the machine and the slow queries together', async () => {
    const system = await subjectUnderTest.find();

    expect(system).toMatchObject({ version: '1.2.3', uptime_seconds: 60, llm_provider: 'anthropic', docker: null });
    expect(system.services.map(({ service, state }) => `${service}:${state}`)).toEqual([
      'api:up',
      'postgres:up',
      'redis:up',
      'llm:down',
      'prometheus:off'
    ]);
    expect(system.queues).toEqual([{ queue: 'search', ready: 3, active: 1, delayed: 3, failed: 4, oldest_ready_ms: 5000 }]);
    expect(system.mac).toEqual({ memory: { used_bytes: 44, total_bytes: 64 }, disk: { used_bytes: 400, total_bytes: 1000 } });
    expect(system.slow_queries).toEqual({
      since: '2026-12-19T06:00:00.000Z',
      queries: [{ query: 'select $1', calls: 2, mean_ms: 120, max_ms: 200, total_ms: 240 }]
    });
    expect(slowQueries.findSlowest).toHaveBeenCalledWith(10, 100);
    expect(system.llm_spend?.month.calls).toBe(0);
  });

  it('marks a model the provider does not have', async () => {
    const report = await health.report();

    settings.findModels.mockResolvedValue([
      { model: 'claude-haiku-5-5', steps: [LLMStepEnum.MAIL] },
      { model: 'claude-typo', steps: [LLMStepEnum.RESUME] }
    ]);
    health.report.mockResolvedValue({ ...report, llm: { ...report.llm, missing_models: ['claude-typo'] } });

    expect((await subjectUnderTest.find()).llm_models).toEqual([
      { model: 'claude-haiku-5-5', steps: ['mail'], is_missing: false },
      { model: 'claude-typo', steps: ['resume'], is_missing: true }
    ]);
  });

  it('does not know the queues when one cannot be read', async () => {
    queues.readAll.mockResolvedValue([{ queue: QueueNameEnum.SEARCH, counts: COUNTS, oldestReadyMs: 0 }, { queue: QueueNameEnum.NOTIFY }]);

    expect((await subjectUnderTest.find()).queues).toBeNull();
  });

  it('keeps the rest when Postgres and a part of the machine cannot be read', async () => {
    settings.findModels.mockRejectedValue(new Error('connection refused'));
    spend.findByDay.mockRejectedValue(new Error('connection refused'));
    slowQueries.findSlowest.mockRejectedValue(new Error('relation "pg_stat_statements" does not exist'));
    host.readDisk.mockRejectedValue(new Error('ENOENT'));

    const system = await subjectUnderTest.find();

    expect([system.llm_models, system.llm_spend, system.slow_queries, system.mac.disk]).toEqual([null, null, null, null]);
    expect(system.mac.memory).not.toBeNull();
    expect(system.queues).toHaveLength(1);
    expect(warn.mock.calls.map(([line]) => (line as { part: string }).part).sort((a, b) => a.localeCompare(b))).toEqual([
      'disk',
      'llm_models',
      'llm_spend',
      'slow_queries'
    ]);
  });
});
