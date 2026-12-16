import { z } from 'zod';

import { ApplicationStatusEnum } from '@job-agent/shared';

import { ApplicationEventErrorEnum } from './application-event-error.enum';
import type { IApplicationEventState } from './application-event-state.interface';

/**
 * Longest note of a status — as the API takes it
 *
 * @type {number}
 */
export const APPLICATION_NOTE_MAX_LENGTH = 2000;

/**
 * A new status as the form holds it
 */
interface IApplicationEventFields {
  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * Day of the event, `YYYY-MM-DD`
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Note; empty is none
   *
   * @var {string | undefined}
   */
  readonly note: string | undefined;
}

/**
 * Today on this machine, `YYYY-MM-DD`
 *
 * @param {Date} [now]
 *
 * @returns {string}
 */
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * The answer of the check: the fields, or the errors by field
 */
type ApplicationEventCheckType =
  | { readonly ok: true; readonly fields: IApplicationEventFields }
  | { readonly ok: false; readonly errors: IApplicationEventState['errors'] };

/**
 * Check a new status — the same check in the browser before sending and in the Server Action: a known status, a real
 * day not after today, a note not too long
 *
 * @param {{ status: unknown, at: unknown, note: unknown }} values
 * @param {unknown} values.status
 * @param {unknown} values.at
 * @param {unknown} values.note
 * @param {string} today
 *
 * @returns {ApplicationEventCheckType}
 */
export function validateApplicationEventForm(
  values: { readonly status: unknown; readonly at: unknown; readonly note: unknown },
  today: string
): ApplicationEventCheckType {
  const status = z.enum(ApplicationStatusEnum).safeParse(values.status);
  const at = z.iso.date().safeParse(values.at);
  const note = typeof values.note === 'string' ? values.note.trim() : '';
  const errors: IApplicationEventState['errors'] = {
    ...(status.success ? {} : { status: ApplicationEventErrorEnum.STATUS_REQUIRED }),
    ...(at.success ? {} : { at: ApplicationEventErrorEnum.DAY_INVALID }),
    ...(at.success && at.data > today ? { at: ApplicationEventErrorEnum.DAY_IN_FUTURE } : {}),
    ...(note.length > APPLICATION_NOTE_MAX_LENGTH ? { note: ApplicationEventErrorEnum.NOTE_TOO_LONG } : {})
  };

  if (!status.success || !at.success || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, fields: { status: status.data, at: at.data, note: note || undefined } };
}
