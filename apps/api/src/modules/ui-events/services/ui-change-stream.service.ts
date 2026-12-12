import { Injectable, type MessageEvent } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type Observable,
  asyncScheduler,
  endWith,
  filter,
  groupBy,
  ignoreElements,
  interval,
  map,
  merge,
  mergeMap,
  share,
  takeUntil,
  throttleTime
} from 'rxjs';

import { type IUIChange, UI_CHANGE_EVENT, UI_HEARTBEAT_EVENT } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { UIChangeSource } from '../sources/ui-change.source.js';

/**
 * The changes as server-sent events for one scope: a burst of changes of one topic is told once at its start and once
 * at its end, never more often than `UI_EVENTS_COALESCE_MS`; a heartbeat keeps a quiet connection open. A stream
 * ends with the changes — when the API stops — so the HTTP server does not wait for it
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

    this.heartbeatMs = configService.get('UI_EVENTS_HEARTBEAT_MS', { infer: true });
    this.coalesced$ = uiChangeSource.changes$.pipe(
      groupBy(change => `${change.scope}\u0000${change.topic}`),
      mergeMap(changes => changes.pipe(throttleTime(coalesceMs, asyncScheduler, { leading: true, trailing: true }))),
      share()
    );
  }

  /**
   * Server-sent events of one scope: its changes and the heartbeat; it ends when the client goes or the changes end
   *
   * @param {string} scope
   *
   * @returns {Observable<MessageEvent>}
   */
  stream(scope: string): Observable<MessageEvent> {
    const changes$ = this.coalesced$.pipe(
      filter(change => change.scope === scope),
      map((change): MessageEvent => ({ type: UI_CHANGE_EVENT, data: { topic: change.topic } })),
      share()
    );
    const changesEnd$ = changes$.pipe(ignoreElements(), endWith(true));
    const heartbeat$ = interval(this.heartbeatMs).pipe(
      map((): MessageEvent => ({ type: UI_HEARTBEAT_EVENT, data: '' })),
      takeUntil(changesEnd$)
    );

    return merge(changes$, heartbeat$);
  }
}
