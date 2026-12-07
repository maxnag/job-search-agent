import { Module } from '@nestjs/common';

import { UIEventsController } from './controllers/ui-events.controller.js';
import { UIChangeStreamService } from './services/ui-change-stream.service.js';
import { PgNotifyUIChangeSource } from './sources/pg-notify-ui-change.source.js';
import { UIChangeSource } from './sources/ui-change.source.js';

/**
 * Data changes told to the web under `/api/events`: the source of changes bound to the Postgres triggers
 */
@Module({
  controllers: [UIEventsController],
  providers: [UIChangeStreamService, { provide: UIChangeSource, useClass: PgNotifyUIChangeSource }]
})
export class UIEventsModule {}
