import { describe, expect, it } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { logSettings } from './log-settings.helper.js';

describe('logSettings', () => {
  it('writes readable lines in development and ships nothing without an endpoint', () => {
    expect(logSettings(createConfigMock({ LOG_LEVEL: 'debug', NODE_ENV: 'development', APP_VERSION: '1.0.0' }))).toEqual({
      level: 'debug',
      readable: true,
      sendOTLP: false,
      version: '1.0.0'
    });
  });

  it('writes JSON elsewhere and ships over OTLP when an endpoint is set', () => {
    expect(
      logSettings(
        createConfigMock({ LOG_LEVEL: 'info', NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp' })
      )
    ).toMatchObject({ readable: false, sendOTLP: true });
  });
});
