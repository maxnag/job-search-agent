import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type IMetricsSettings, startMetrics } from '@job-agent/metrics';

import { requestLogger, testLogger } from '../../test/server-logger.mock';
import { startWebMetrics } from './metrics';

vi.mock('@job-agent/metrics', () => ({ startMetrics: vi.fn() }));

/**
 * The settings the metrics were started with
 *
 * @returns {Promise<IMetricsSettings>}
 */
async function startedSettings(): Promise<IMetricsSettings> {
  await startWebMetrics();

  return vi.mocked(startMetrics).mock.lastCall![0];
}

describe('startWebMetrics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts the metrics of the process `web` and leaves the machine to the API', async () => {
    expect(await startedSettings()).toMatchObject({ serviceName: 'web', collectHost: false, intervalMs: 15000 });
  });

  it('logs a lost and a restored sending under a request id of its own', async () => {
    const settings = await startedSettings();

    settings.onSendingLost(new Error('ECONNREFUSED'));
    settings.onSendingRestored();

    expect(requestLogger).toHaveBeenCalledWith('WebMetrics', expect.stringMatching(/^[\da-f-]{36}$/));
    expect(testLogger.warn).toHaveBeenCalledWith({
      message: 'Metrics not sent, no more lines until they are',
      reason: 'ECONNREFUSED'
    });
    expect(testLogger.info).toHaveBeenCalledWith({ message: 'Metrics sent again' });
  });
});
