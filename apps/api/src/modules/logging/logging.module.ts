import { Global, Module } from '@nestjs/common';

import { LogFlushService } from './services/log-flush.service.js';
import { RequestContextService } from './services/request-context.service.js';

/**
 * The request id of a chain, for every module, and the last lines sent before the process stops: the logger itself
 * comes from `LoggerModule` of the process
 */
@Global()
@Module({
  providers: [RequestContextService, LogFlushService],
  exports: [RequestContextService]
})
export class LoggingModule {}
