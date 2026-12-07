import { Injectable, type MessageEvent } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Observable, asyncScheduler, filter, groupBy, interval, map, merge, mergeMap, share, throttleTime } from 'rxjs';

import { type IUIChange, UI_CHANGE_EVENT, UI_HEARTBEAT_EVENT } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { UIChangeSource } from '../sources/ui-change.source.js';

/**
 * Milliseconds in a second
 *
 * @type {number}
 */
const MS_PER_SECOND = 1000;

/**
 * The changes as server-sent events for one scope: a burst of changes of one topic is told once at its start and once
 * at its end, never more often than `UI_EVENTS_COALESCE_MS`; a heartbeat keeps a quiet connection open
 */
@Injectable()
export class UIChangeStreamService {
  /**
   * Changes of every scope after coalescing, shared by every connection
   *
   * @var {Observable<IUIChange>}
   */
  private readonly coalesced$: Observable<IUIChange>;

  /**
   * Pause between two heartbeats, in milliseconds
   *
   * @var {number}
   */
  private readonly heartbeatMs: number;

  /**
   * @param {UIChangeSource} uiChangeSource
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(uiChangeSource: UIChangeSource, configService: ConfigService<IEnv, true>) {
    const coalesceMs = configService.get('UI_EVENTS_COALESCE_MS', { infer: true });

    this.heartbeatMs = configService.get('UI_EVENTS_HEARTBEAT_SECONDS', { infer: true }) * MS_PER_SECOND;
    this.coalesced$ = uiChangeSource.changes$.pipe(
      groupBy(change => `${change.scope}\u0000${change.topic}`),
      mergeMap(changes => changes.pipe(throttleTime(coalesceMs, asyncScheduler, { leading: true, trailing: true }))),
      share()
    );
  }

  /**
   * Server-sent events of one scope: its changes and the heartbeat; it ends when the client goes
   *
   * @param {string} scope
   *
   * @returns {Observable<MessageEvent>}
   */
  stream(scope: string): Observable<MessageEvent> {
    const changes$ = this.coalesced$.pipe(
      filter(change => change.scope === scope),
      map((change): MessageEvent => ({ type: UI_CHANGE_EVENT, data: { topic: change.topic } }))
    );
    const heartbeat$ = interval(this.heartbeatMs).pipe(map((): MessageEvent => ({ type: UI_HEARTBEAT_EVENT, data: '' })));

    return merge(changes$, heartbeat$);
  }
}
