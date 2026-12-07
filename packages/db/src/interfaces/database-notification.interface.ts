import type { Notification } from 'pg';

/**
 * A notification a listener receives: its channel and its text payload
 */
export type DatabaseNotification = Notification;
