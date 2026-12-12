import { Module } from '@nestjs/common';

import { ShutdownLogService } from './services/shutdown-log.service.js';

/**
 * The start and the stop of the API process
 */
@Module({
  providers: [ShutdownLogService]
})
export class LifecycleModule {}
