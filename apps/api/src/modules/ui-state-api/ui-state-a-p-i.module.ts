import { Module } from '@nestjs/common';

import { UIStateController } from './controllers/ui-state.controller.js';
import { UIStateAPIService } from './services/ui-state-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/ui-state`: the owner's choices the web remembers, kept in Redis
 */
@Module({
  controllers: [UIStateController],
  providers: [UIStateAPIService]
})
export class UIStateAPIModule {}
