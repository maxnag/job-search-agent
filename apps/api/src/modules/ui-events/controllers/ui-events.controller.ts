import { Controller, type MessageEvent, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';

import { UI_CHANGE_OWNER_SCOPE } from '@job-agent/shared';

import { UIChangeStreamService } from '../services/ui-change-stream.service.js';

/**
 * The stream of data changes the web refreshes its pages by
 */
@Controller('api/events')
export class UIEventsController {
  /**
   * @param {UIChangeStreamService} uiChangeStreamService
   */
  constructor(private readonly uiChangeStreamService: UIChangeStreamService) {}

  /**
   * Server-sent events: `change` with the topic that changed, `heartbeat` to keep the connection open. The owner's
   * changes only — the application has one user
   *
   * @returns {Observable<MessageEvent>}
   */
  @Sse()
  stream(): Observable<MessageEvent> {
    return this.uiChangeStreamService.stream(UI_CHANGE_OWNER_SCOPE);
  }
}
