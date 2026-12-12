import { EventEmitter } from 'node:events';

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IUIChange } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { PgNotifyUIChangeSource } from './pg-notify-ui-change.source.js';

/**
 * A listening connection that answers as told
 */
class FakeListener extends EventEmitter {
  /**
   * Open the connection
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly connect = vi.fn(() => Promise.resolve());

  /**
   * Run a statement
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly query = vi.fn(() => Promise.resolve());

  /**
   * Close the connection
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly end = vi.fn(() => Promise.resolve());
}

const createDatabaseListener = vi.hoisted(() => vi.fn());

vi.mock('@job-agent/db', () => ({ createDatabaseListener }));

describe('PgNotifyUIChangeSource (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: PgNotifyUIChangeSource;
  let listeners: FakeListener[];
  let changes: IUIChange[];
  let completed: boolean;

  /**
   * Start the source and let its connection open
   *
   * @returns {Promise<void>}
   */
  const start = async (): Promise<void> => {
    subjectUnderTest.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(0);
  };

  /**
   * Tell a notification on the last connection
   *
   * @param {string | undefined} payload
   *
   * @returns {void}
   */
  const notify = (payload: string | undefined): void => {
    listeners.at(-1)?.emit('notification', { channel: 'ui_changes', payload, processId: 1 });
  };

  /**
   * Make the next connection fail as told
   *
   * @param {(listener: FakeListener) => void} breakIt
   *
   * @returns {void}
   */
  const failNextConnection = (breakIt: (listener: FakeListener) => void): void => {
    createDatabaseListener.mockImplementationOnce(() => {
      const listener = new FakeListener();

      breakIt(listener);
      listeners.push(listener);

      return listener;
    });
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    listeners = [];
    changes = [];
    completed = false;
    createDatabaseListener.mockReset().mockImplementation(() => {
      const listener = new FakeListener();

      listeners.push(listener);

      return listener;
    });
    moduleFixture = await Test.createTestingModule({
      providers: [
        PgNotifyUIChangeSource,
        {
          provide: ConfigService,
          useValue: createConfigMock({ DATABASE_URL: 'postgres://localhost/db', DATABASE_CONNECTION_TIMEOUT_MS: 5000 })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(PgNotifyUIChangeSource);
    subjectUnderTest.changes$.subscribe({
      next: change => changes.push(change),
      complete: () => {
        completed = true;
      }
    });
  });

  afterEach(async () => {
    await moduleFixture.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('opens its own connection from the configuration and listens to the channel', async () => {
    await start();

    expect(createDatabaseListener).toHaveBeenCalledWith({ url: 'postgres://localhost/db', connectionTimeoutMs: 5000 });
    expect(listeners[0]?.query).toHaveBeenCalledWith('LISTEN "ui_changes"');
    expect(changes).toEqual([]);
  });

  it('passes a notification on as a change', async () => {
    await start();
    notify('{"scope":"owner","topic":"sources"}');

    expect(changes).toEqual([{ scope: 'owner', topic: 'sources' }]);
  });

  it.each([
    ['not JSON', 'sources'],
    ['an unknown topic', '{"scope":"owner","topic":"mail"}'],
    ['an empty scope', '{"scope":"","topic":"sources"}'],
    ['no payload', undefined]
  ])('drops a notification with %s and warns', async (_case, payload) => {
    await start();
    notify(payload);

    expect(changes).toEqual([]);
    expect(Logger.prototype.warn).toHaveBeenCalledWith({ message: 'Data change of an unknown shape dropped', channel: 'ui_changes' });
  });

  it('retries after 5 seconds when the connection is refused, then tells every topic', async () => {
    failNextConnection(listener => listener.connect.mockRejectedValue(new Error('connection refused')));

    await start();

    expect(listeners[0]?.end).toHaveBeenCalled();
    expect(Logger.prototype.warn).toHaveBeenCalledWith({
      message: 'Listening to data changes lost, retrying',
      error: 'connection refused',
      retry_in_ms: 5000
    });

    await vi.advanceTimersByTimeAsync(4999);
    expect(listeners).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(listeners).toHaveLength(2);
    expect(changes.map(change => change.topic)).toEqual([
      'vacancies',
      'applications',
      'sources',
      'candidates',
      'resumes',
      'viewed',
      'job_mail'
    ]);
    expect(changes.every(change => change.scope === 'owner')).toBe(true);
  });

  it('retries once per lost connection and forgets the notifications of the old one', async () => {
    await start();

    const lost = listeners[0];

    lost?.emit('error', new Error('terminated'));
    lost?.emit('error', new Error('terminated again'));

    expect(Logger.prototype.warn).toHaveBeenCalledTimes(1);
    expect(lost?.listenerCount('notification')).toBe(0);

    await vi.advanceTimersByTimeAsync(5000);
    expect(listeners).toHaveLength(2);
  });

  it('logs the reason of a loss that is not an error object', async () => {
    failNextConnection(listener => listener.query.mockRejectedValue('denied'));

    await start();

    expect(Logger.prototype.warn).toHaveBeenCalledWith(expect.objectContaining({ error: 'denied' }));
  });

  it('closes the connection and completes the changes on shutdown', async () => {
    await start();
    await subjectUnderTest.beforeApplicationShutdown();

    expect(listeners[0]?.end).toHaveBeenCalled();
    expect(completed).toBe(true);
  });

  it('plans no retry after shutdown', async () => {
    await start();
    await subjectUnderTest.beforeApplicationShutdown();
    listeners[0]?.emit('error', new Error('terminated'));
    await vi.advanceTimersByTimeAsync(5000);

    expect(listeners).toHaveLength(1);
    expect(Logger.prototype.warn).not.toHaveBeenCalled();
  });

  it('cancels a planned retry on shutdown and survives a failing close', async () => {
    await start();
    listeners[0]?.end.mockRejectedValue(new Error('already closed'));
    listeners[0]?.emit('error', new Error('terminated'));

    await expect(subjectUnderTest.beforeApplicationShutdown()).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(5000);

    expect(listeners).toHaveLength(1);
  });
});
