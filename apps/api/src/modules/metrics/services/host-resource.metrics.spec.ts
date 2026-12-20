import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Meter, ObservableCallback, ObservableGauge } from '@opentelemetry/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HostResourceMetrics } from './host-resource.metrics.js';
import { HostResourceService } from './host-resource.service.js';
import { MetricsService } from './metrics.service.js';

describe('HostResourceMetrics (unit)', () => {
  const callbacks = new Map<string, ObservableCallback>();
  let moduleFixture: TestingModule;
  let subjectUnderTest: HostResourceMetrics;
  let host: DeepMocked<HostResourceService>;

  /**
   * Values an instrument observes
   *
   * @param {string} name
   *
   * @returns {Promise<unknown[][]>}
   */
  async function observed(name: string): Promise<unknown[][]> {
    const observe = vi.fn();

    await callbacks.get(name)?.({ observe });

    return observe.mock.calls;
  }

  beforeEach(async () => {
    const meter = createMock<Meter>({
      createObservableGauge: (name: string) =>
        createMock<ObservableGauge>({
          addCallback: (callback: ObservableCallback) => {
            callbacks.set(name, callback);
          }
        })
    });

    host = createMock<HostResourceService>();
    host.readMemory.mockResolvedValue({ available: 20, used: 44 });
    host.readDisk.mockResolvedValue({ available: 600, used: 400 });
    moduleFixture = await Test.createTestingModule({
      providers: [HostResourceMetrics, { provide: MetricsService, useValue: { meter } }, { provide: HostResourceService, useValue: host }]
    }).compile();
    subjectUnderTest = moduleFixture.get(HostResourceMetrics);
    subjectUnderTest.onModuleInit();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('observes the memory and the disk by state', async () => {
    expect(await observed('system.memory.usage')).toEqual([
      [20, { 'system.memory.state': 'available' }],
      [44, { 'system.memory.state': 'used' }]
    ]);
    expect(await observed('system.filesystem.usage')).toEqual([
      [600, { 'system.filesystem.state': 'available' }],
      [400, { 'system.filesystem.state': 'used' }]
    ]);
  });

  it('leaves a gap when a resource cannot be read', async () => {
    const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

    host.readDisk.mockRejectedValue(new Error('ENOENT'));

    expect((await observed('system.filesystem.usage')).map(([value]) => value)).toEqual([Number.NaN, Number.NaN]);
    expect(debug).toHaveBeenCalledWith({ message: 'Resource not measured', resource: 'system.filesystem.state', reason: 'ENOENT' });
  });
});
