import type { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import type { OutOfFundsService } from '../../billing/services/out-of-funds.service.js';
import type { LLMClient } from '../clients/l-l-m.client.js';
import type { LLMCallRecorderService } from '../services/l-l-m-call-recorder.service.js';
import type { LLMSettingsService } from '../services/l-l-m-settings.service.js';

/**
 * Builds the adapter of one LLM provider from the configuration; the flags of the paid APIs are absent in a process
 * without Redis
 */
export type LLMClientFactoryType = (
  configService: ConfigService<IEnv, true>,
  llmSettingsService: LLMSettingsService,
  llmCallRecorder: LLMCallRecorderService,
  outOfFundsService?: OutOfFundsService
) => LLMClient;
