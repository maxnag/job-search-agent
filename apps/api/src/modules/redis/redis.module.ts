import { Global, Module } from '@nestjs/common';

import { QueueAddLimitService } from './services/queue-add-limit.service.js';
import { RedisService } from './services/redis.service.js';

/**
 * The application's own Redis connection and the limit an action of the owner waits for a queue
 */
@Global()
@Module({
  providers: [RedisService, QueueAddLimitService],
  exports: [RedisService, QueueAddLimitService]
})
export class RedisModule {}
