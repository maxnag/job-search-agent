import { BeforeApplicationShutdown, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { type Observable, Subject } from 'rxjs';

import { type DatabaseListener, type DatabaseNotification, createDatabaseListener } from '@job-agent/db';
import { type IUIChange, UIChangeTopicEnum, UI_CHANGE_CHANNEL, UI_CHANGE_OWNER_SCOPE } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { uiChangePayloadSchema } from '../schemas/ui-change-payload.schema.js';
import { UIChangeSource } from './ui-change.source.js';

/**
 * Pause before the next attempt to listen after the connection is lost
 *
 * @type {number}
 */
const RECONNECT_DELAY_MS = 5000;

/**
 * The `LISTEN` statement of the channel, the name quoted
 *
 * @type {string}
 */
const LISTEN_STATEMENT: string = new PgDialect().sqlToQuery(sql`LISTEN ${sql.identifier(UI_CHANGE_CHANNEL)}`).sql;

/**
 * Changes told by the Postgres triggers (`pg_notify`): one connection of its own, outside the pool — a listening
 * connection is held for the life of the application. A lost connection is opened again; after it every topic is
 * told as changed, since what was written meanwhile is unknown
 */
@Injectable()
export class PgNotifyUIChangeSource extends UIChangeSource implements OnApplicationBootstrap, BeforeApplicationShutdown {
  /**
   * Logger of the source
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(PgNotifyUIChangeSource.name);

  /**
   * Changes as they come
   *
   * @var {Subject<IUIChange>}
   */
  private readonly subject = new Subject<IUIChange>();

  /**
   * Every change as it comes, for every scope; it never completes before the shutdown
   *
   * @var {Observable<IUIChange>}
   */
  readonly changes$: Observable<IUIChange> = this.subject.asObservable();

  /**
   * The listening connection, while there is one
   *
   * @var {DatabaseListener | undefined}
   */
  private client: DatabaseListener | undefined;

  /**
   * The next attempt to listen, while one is planned
   *
   * @var {NodeJS.Timeout | undefined}
   */
  private reconnectTimer: NodeJS.Timeout | undefined;

  /**
   * The application is shutting down: a lost connection is not opened again
   *
   * @var {boolean}
   */
  private stopped = false;

  /**
   * The connection has been lost at least once
   *
   * @var {boolean}
   */
  private wasLost = false;

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(private readonly configService: ConfigService<IEnv, true>) {
    super();
  }

  /**
   * Start listening without holding up the start: the API works without the changes too
   *
   * @returns {void}
   */
  onApplicationBootstrap(): void {
    void this.listen();
  }

  /**
   * Stop listening before the HTTP server closes: the changes end, the event streams end with them, and the server does
   * not wait for them
   *
   * @returns {Promise<void>}
   */
  async beforeApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.subject.complete();
    await this.client?.end().catch(() => undefined);
  }

  /**
   * Open a connection and listen to the channel; on a failure plan the next attempt
   *
   * @returns {Promise<void>}
   */
  private async listen(): Promise<void> {
    const client = createDatabaseListener({
      url: this.configService.get('DATABASE_URL', { infer: true }),
      connectionTimeoutMs: this.configService.get('DATABASE_CONNECTION_TIMEOUT_MS', { infer: true })
    });

    this.client = client;
    client.on('notification', (notification: DatabaseNotification) => this.onNotification(notification));
    client.on('error', (error: Error) => this.onLost(client, error));

    try {
      await client.connect();
      await client.query(LISTEN_STATEMENT);
    } catch (error) {
      this.onLost(client, error);

      return;
    }

    this.logger.log({ message: 'Listening to data changes', channel: UI_CHANGE_CHANNEL });

    if (this.wasLost) {
      this.tellEveryTopic();
    }
  }

  /**
   * Pass a notification on as a change; a payload of an unknown shape is dropped
   *
   * @param {DatabaseNotification} notification
   *
   * @returns {void}
   */
  private onNotification(notification: DatabaseNotification): void {
    let payload: unknown;

    try {
      payload = JSON.parse(notification.payload ?? '');
    } catch {
      payload = undefined;
    }

    const parsed = uiChangePayloadSchema.safeParse(payload);

    if (!parsed.success) {
      this.logger.warn({ message: 'Data change of an unknown shape dropped', channel: notification.channel });

      return;
    }

    this.subject.next(parsed.data);
  }

  /**
   * Forget a lost connection and plan the next attempt, once per connection
   *
   * @param {DatabaseListener} client
   * @param {unknown} error
   *
   * @returns {void}
   */
  private onLost(client: DatabaseListener, error: unknown): void {
    if (this.stopped || this.client !== client) {
      return;
    }

    this.client = undefined;
    this.wasLost = true;
    client.removeAllListeners('notification');
    void client.end().catch(() => undefined);

    this.logger.warn({
      message: 'Listening to data changes lost, retrying',
      error: error instanceof Error ? error.message : String(error),
      retry_in_ms: RECONNECT_DELAY_MS
    });

    this.reconnectTimer = setTimeout(() => void this.listen(), RECONNECT_DELAY_MS);
  }

  /**
   * Tell every topic as changed: the changes written while nobody listened are unknown
   *
   * @returns {void}
   */
  private tellEveryTopic(): void {
    for (const topic of Object.values(UIChangeTopicEnum)) {
      this.subject.next({ scope: UI_CHANGE_OWNER_SCOPE, topic });
    }
  }
}
