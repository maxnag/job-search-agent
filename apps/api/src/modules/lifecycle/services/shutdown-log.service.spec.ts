import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShutdownLogService } from './shutdown-log.service.js';

describe('ShutdownLogService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ShutdownLogService;
  let log: ReturnType<typeof vi.spyOn>;

  /**
   * Listeners of a signal the service added
   *
   * @param {NodeJS.Signals} signal
   *
   * @returns {number}
   */
  const listenersOf = (signal: NodeJS.Signals): number =>
    process.listeners(signal).filter(listener => listener === Reflect.get(subjectUnderTest, 'onSignal')).length;

  beforeEach(async () => {
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    moduleFixture = await Test.createTestingModule({ providers: [ShutdownLogService] }).compile();
    subjectUnderTest = moduleFixture.get(ShutdownLogService);
  });

  afterEach(async () => {
    subjectUnderTest.onApplicationShutdown();
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('listens to SIGTERM and SIGINT once the application has started', () => {
    subjectUnderTest.onApplicationBootstrap();

    expect(listenersOf('SIGTERM')).toBe(1);
    expect(listenersOf('SIGINT')).toBe(1);
  });

  it('tells the start of the stop at the first signal and stops listening, so a second signal kills the process', () => {
    subjectUnderTest.onApplicationBootstrap();
    process.emit('SIGTERM', 'SIGTERM');

    expect(log).toHaveBeenCalledWith({ message: 'API stopping', signal: 'SIGTERM' });
    expect(listenersOf('SIGTERM')).toBe(0);
    expect(listenersOf('SIGINT')).toBe(0);
  });

  it('ends the stop with its duration from the signal', () => {
    vi.spyOn(performance, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1517.6);
    subjectUnderTest.onApplicationBootstrap();
    process.emit('SIGINT', 'SIGINT');

    subjectUnderTest.onApplicationShutdown('SIGINT');

    expect(log).toHaveBeenLastCalledWith({ message: 'API stopped', signal: 'SIGINT', duration_ms: 518 });
  });

  it('ends a stop without a signal — app.close() — without a duration and stops listening', () => {
    subjectUnderTest.onApplicationBootstrap();

    subjectUnderTest.onApplicationShutdown();

    expect(log).toHaveBeenCalledWith({ message: 'API stopped', signal: undefined, duration_ms: undefined });
    expect(listenersOf('SIGTERM')).toBe(0);
  });
});
