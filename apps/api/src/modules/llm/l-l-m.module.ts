import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../config/env.schema.js';
import { OutOfFundsService } from '../billing/services/out-of-funds.service.js';
import { LLM_CLIENT_FACTORIES } from './clients/l-l-m-client.factories.js';
import { LLMClient } from './clients/l-l-m.client.js';
import { LLMCallRepository } from './repositories/l-l-m-call.repository.js';
import { LLMPriceRepository } from './repositories/l-l-m-price.repository.js';
import { LLMSettingsRepository } from './repositories/l-l-m-settings.repository.js';
import { LLMCallRecorderService } from './services/l-l-m-call-recorder.service.js';
import { LLMPriceService } from './services/l-l-m-price.service.js';
import { LLMSettingsService } from './services/l-l-m-settings.service.js';

/**
 * The LLM port bound to the adapter of `LLM_PROVIDER`, built by its factory in `LLM_CLIENT_FACTORIES`
 */
@Module({
  providers: [
    LLMSettingsRepository,
    LLMSettingsService,
    LLMPriceRepository,
    LLMPriceService,
    LLMCallRepository,
    LLMCallRecorderService,
    {
      provide: LLMClient,
      inject: [ConfigService, LLMSettingsService, LLMCallRecorderService, { token: OutOfFundsService, optional: true }],
      useFactory: (
        configService: ConfigService<IEnv, true>,
        llmSettingsService: LLMSettingsService,
        llmCallRecorder: LLMCallRecorderService,
        outOfFundsService?: OutOfFundsService
      ) =>
        LLM_CLIENT_FACTORIES[configService.get('LLM_PROVIDER', { infer: true })](
          configService,
          llmSettingsService,
          llmCallRecorder,
          outOfFundsService
        )
    }
  ],
  exports: [LLMClient, LLMSettingsService]
})
export class LLMModule {}
