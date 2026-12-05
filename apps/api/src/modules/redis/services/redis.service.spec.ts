import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { RedisService } from './redis.service.js';

const redis = vi.hoisted(() => ({
  ping: vi.fn(),
  quit: vi.fn(),
  disconnect: vi.fn(),
  on: vi.fn(),
  options: vi.fn(),
  hgetall: vi.fn(),
  hset: vi.fn(),
  status: 'ready'
}));

vi.mock('ioredis', () => ({
  Redis: class {
    /**
     * Fake `ping`
     *
     * @var {Mock}
     */
    ping = redis.ping;

    /**
     * Fake `quit`
     *
     * @var {Mock}
     */
    quit = redis.quit;

    /**
     * Fake `disconnect`
     *
     * @var {Mock}
     */
    disconnect = redis.disconnect;

    /**
     * Fake `on`
     *
     * @var {Mock}
     */
    on = redis.on;

    /**
     * Fake `hgetall`
     *
     * @var {Mock}
     */
    hgetall = redis.hgetall;

    /**
     * Fake `hset`
     *
     * @var {Mock}
     */
    hset = redis.hset;

    /**
     * Status of the fake connection
     *
     * @returns {string}
     */
    get status(): string {
      return redis.status;
    }

    constructor(options: unknown) {
      redis.options(options);
    }
  }
}));

describe('RedisService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: RedisService;

  beforeEach(async () => {
    vi.clearAllMocks();
    moduleFixture = await Test.createTestingModule({
      providers: [
        RedisService,
        { provide: ConfigService, useValue: createConfigMock({ REDIS_HOST: 'localhost', REDIS_PORT: 6380, HEALTH_CHECK_TIMEOUT_MS: 3000 }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(RedisService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('connects with the configured host, port and timeout', () => {
    expect(redis.options).toHaveBeenCalledWith({ host: 'localhost', port: 6380, connectTimeout: 3000, maxRetriesPerRequest: 1 });
  });

  it('pings Redis', async () => {
    await subjectUnderTest.ping();

    expect(redis.ping).toHaveBeenCalled();
  });

  it('reads every field of a hash', async () => {
    redis.hgetall.mockResolvedValue({ color_scheme: 'dark' });

    await expect(subjectUnderTest.hashGetAll('jsa:ui-state')).resolves.toEqual({ color_scheme: 'dark' });
    expect(redis.hgetall).toHaveBeenCalledWith('jsa:ui-state');
  });

  it('sets one field of a hash', async () => {
    redis.hset.mockResolvedValue(1);

    await subjectUnderTest.hashSet('jsa:ui-state', 'color_scheme', 'dark');

    expect(redis.hset).toHaveBeenCalledWith('jsa:ui-state', 'color_scheme', 'dark');
  });

  it('logs a connection error as a warning instead of crashing', () => {
    const handler = redis.on.mock.calls.find(([event]) => event === 'error')?.[1] as (error: Error) => void;

    expect(() => handler(new Error('ECONNREFUSED'))).not.toThrow();
  });

  it('tells whether Redis answers on the connection', () => {
    redis.status = 'ready';

    expect(subjectUnderTest.isConnected()).toBe(true);

    redis.status = 'reconnecting';

    expect(subjectUnderTest.isConnected()).toBe(false);
  });

  it('quits on shutdown while Redis is connected', async () => {
    redis.status = 'ready';

    await subjectUnderTest.onApplicationShutdown();

    expect(redis.quit).toHaveBeenCalled();
    expect(redis.disconnect).not.toHaveBeenCalled();
  });

  it.each(['reconnecting', 'connecting', 'end'])('drops a connection that is %s on shutdown instead of waiting for it', async status => {
    redis.status = status;

    await subjectUnderTest.onApplicationShutdown();

    expect(redis.disconnect).toHaveBeenCalled();
    expect(redis.quit).not.toHaveBeenCalled();
  });
});
