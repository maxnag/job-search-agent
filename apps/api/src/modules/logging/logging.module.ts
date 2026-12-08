import { Global, Module } from '@nestjs/common';

import { RequestContextService } from './services/request-context.service.js';

/**
 * The request id of a chain, for every module: the logger itself comes from `LoggerModule` of the process
 */
@Global()
@Module({
  providers: [RequestContextService],
  exports: [RequestContextService]
})
export class LoggingModule {}
