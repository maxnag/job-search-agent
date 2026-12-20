import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createDatabaseConnection } from './client.js';

vi.mock('pg', async () => {
  const { EventEmitter } = await import('node:events');

  return { Client: class extends EventEmitter {}, Pool: class extends EventEmitter {} };
});

describe('createDatabaseConnection (unit)', () => {
  const options = { url: 'postgres://localhost/db', connectionTimeoutMs: 5000 };
  const onLost = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('survives a lost connection without a callback', () => {
    const { pool } = createDatabaseConnection(options);

    expect(() => pool.emit('error', new Error('terminating connection'), {})).not.toThrow();
  });

  it('tells of an outage once, with the first error', () => {
    const { pool } = createDatabaseConnection(options, onLost);
    const firstError = new Error('first');

    pool.emit('error', firstError, {});
    pool.emit('error', new Error('second'), {});

    expect(onLost).toHaveBeenCalledTimes(1);
    expect(onLost).toHaveBeenCalledWith(firstError);
  });

  it('tells of the next outage after a new connection', () => {
    const { pool } = createDatabaseConnection(options, onLost);

    pool.emit('error', new Error('first'), {});
    pool.emit('connect', {});
    pool.emit('error', new Error('second'), {});

    expect(onLost).toHaveBeenCalledTimes(2);
  });
});
