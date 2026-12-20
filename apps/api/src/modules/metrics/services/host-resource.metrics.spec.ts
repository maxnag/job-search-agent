import { statfs } from 'node:fs/promises';

import { createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Meter, ObservableCallback, ObservableGauge } from '@opentelemetry/api';
import { mem } from 'systeminformation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { HostResourceMetrics } from './host-resource.metrics.js';
import { MetricsService } from './metrics.service.js';

vi.mock('node:fs/promises', () => ({ statfs: vi.fn() }));
vi.mock('systeminformation', () => ({ mem: vi.fn() }));

describe('HostResourceMetrics (unit)', () => {
  const callbacks = new Map<string, ObservableCallback>();

  /**
   * Create the instruments with the given folder of the databases
   *
   * @param {string} [dataDirectory]
   *
   * @returns {Promise<HostResourceMetrics>}
   */
  async function init(dataDirectory?: string): Promise<HostResourceMetrics> {
    const meter = createMock<Meter>({
      createObservableGauge: (name: string) =>
        createMock<ObservableGauge>({
          addCallback: (callback: ObservableCallback) => {
            callbacks.set(name, callback);
          }
        })
    });
    const moduleFixture = await Test.createTestingModule({
      providers: [
        HostResourceMetrics,
        { provide: MetricsService, useValue: { meter } },
        { provide: ConfigService, useValue: createConfigMock({ DOCKER_DATA_DIRECTORY: dataDirectory }) }
      ]
    }).compile();
    const subjectUnderTest = moduleFixture.get(HostResourceMetrics);

    subjectUnderTest.onModuleInit();

    return subjectUnderTest;
  }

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

  beforeEach(() => {
    callbacks.clear();
    vi.mocked(mem).mockResolvedValue({ total: 64, free: 1, available: 20 } as Awaited<ReturnType<typeof mem>>);
    vi.mocked(statfs).mockResolvedValue({ blocks: 100, bavail: 60, bfree: 70, bsize: 10 } as Awaited<ReturnType<typeof statfs>>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should be defined', async () => {
    expect(await init()).toBeDefined();
  });

  it('counts the memory an application can get as available, not only the free one', async () => {
    await init();

    expect(await observed('system.memory.usage')).toEqual([
      [20, { 'system.memory.state': 'available' }],
      [44, { 'system.memory.state': 'used' }]
    ]);
  });

  it('measures the disk in bytes', async () => {
    await init();

    expect(await observed('system.filesystem.usage')).toEqual([
      [600, { 'system.filesystem.state': 'available' }],
      [400, { 'system.filesystem.state': 'used' }]
    ]);
  });

  it.each([
    ['the folder of the databases', '/volumes/data', '/volumes/data'],
    ['the working folder for a relative one', './.data', process.cwd()],
    ['the working folder when none is set', undefined, process.cwd()]
  ])('reads the disk of %s', async (_case, dataDirectory, expected) => {
    await init(dataDirectory);
    await observed('system.filesystem.usage');

    expect(statfs).toHaveBeenCalledWith(expected);
  });

  it('leaves a gap when a resource cannot be read', async () => {
    const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

    vi.mocked(statfs).mockRejectedValue(new Error('ENOENT'));
    await init();

    expect(await observed('system.filesystem.usage')).toEqual([
      [Number.NaN, { 'system.filesystem.state': 'available' }],
      [Number.NaN, { 'system.filesystem.state': 'used' }]
    ]);
    expect(debug).toHaveBeenCalledWith({ message: 'Resource not measured', resource: 'system.filesystem.state', reason: 'ENOENT' });
  });
});
