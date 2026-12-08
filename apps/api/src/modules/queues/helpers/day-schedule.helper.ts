import type { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import { HOURS_IN_DAY, MINUTES_IN_HOUR } from '../constants/day.constants.js';
import type { IQuietHours } from '../interfaces/quiet-hours.interface.js';

/**
 * Where the hour field stands, by the number of fields: five, or six with the seconds first
 *
 * @type {Readonly<Record<number, number>>}
 */
const CRON_HOUR_FIELD: Readonly<Record<number, number>> = { 5: 1, 6: 2 };

/**
 * A field of a cron pattern: `*`, a value, a range `a-b`, each with an optional step `/n`
 *
 * @type {RegExp}
 */
const CRON_PART = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/;

/**
 * The hours the schedulers run, from the end of the quiet hours to the hour before they start; every hour without
 * quiet hours
 *
 * @param {IQuietHours} quiet
 *
 * @returns {number[]}
 */
export function activeHours(quiet: IQuietHours): number[] {
  const count = (quiet.start - quiet.end + HOURS_IN_DAY) % HOURS_IN_DAY || HOURS_IN_DAY;

  return Array.from({ length: count }, (_value, index) => (quiet.end + index) % HOURS_IN_DAY);
}

/**
 * Whether an hour falls into the quiet hours
 *
 * @param {number} hour
 * @param {IQuietHours} quiet
 *
 * @returns {boolean}
 */
export function isQuietHour(hour: number, quiet: IQuietHours): boolean {
  return !activeHours(quiet).includes(hour);
}

/**
 * A step that divides a whole cycle — minutes of an hour or hours of a day
 *
 * @param {number} step
 * @param {number} cycle
 *
 * @returns {boolean}
 */
export function dividesCycle(step: number, cycle: number): boolean {
  return Number.isInteger(step) && step > 0 && step <= cycle && cycle % step === 0;
}

/**
 * The steps that divide a whole cycle, for the message of a wrong interval
 *
 * @param {number} cycle
 *
 * @returns {number[]}
 */
export function cycleDivisors(cycle: number): number[] {
  return Array.from({ length: cycle }, (_value, index) => index + 1).filter(step => cycle % step === 0);
}

/**
 * Cron pattern of a job every `minutes` minutes, on the hour and after, in the active hours only — the first of the
 * day runs at the end of the quiet hours
 *
 * @param {number} minutes A divisor of 60
 * @param {IQuietHours} quiet
 *
 * @throws {Error} `SCHEDULE_INTERVAL_INVALID` if the minutes do not divide an hour
 *
 * @returns {string}
 */
export function everyMinutesPattern(minutes: number, quiet: IQuietHours): string {
  if (!dividesCycle(minutes, MINUTES_IN_HOUR)) {
    throw new Error(`SCHEDULE_INTERVAL_INVALID: ${minutes} minutes`);
  }

  const minute = minutes === MINUTES_IN_HOUR ? '0' : `*/${minutes}`;

  return `${minute} ${activeHours(quiet).join(',')} * * *`;
}

/**
 * Cron pattern of a job every `hours` hours from the end of the quiet hours, in the active hours only
 *
 * @param {number} hours A divisor of 24
 * @param {IQuietHours} quiet
 *
 * @throws {Error} `SCHEDULE_INTERVAL_INVALID` if the hours do not divide a day
 *
 * @returns {string}
 */
export function everyHoursPattern(hours: number, quiet: IQuietHours): string {
  if (!dividesCycle(hours, HOURS_IN_DAY)) {
    throw new Error(`SCHEDULE_INTERVAL_INVALID: ${hours} hours`);
  }

  return `0 ${activeHours(quiet)
    .filter((_hour, index) => index % hours === 0)
    .join(',')} * * *`;
}

/**
 * The hours of a day the hour field of a cron pattern names — five fields, or six with the seconds first; null for a
 * field this reader does not understand
 *
 * @param {string} pattern
 *
 * @returns {number[] | null}
 */
export function cronHours(pattern: string): number[] | null {
  const fields = pattern.trim().split(/\s+/);
  const field = fields[CRON_HOUR_FIELD[fields.length] ?? -1];
  const hours = new Set<number>();

  for (const part of field?.split(',') ?? [undefined]) {
    const match = part === undefined ? null : CRON_PART.exec(part);

    if (!match?.[1]) {
      return null;
    }

    const [from, to] = match[1] === '*' ? [0, HOURS_IN_DAY - 1] : match[1].split('-').map(value => +value);
    const last = to ?? (match[2] === undefined ? from : HOURS_IN_DAY - 1);
    const step = match[2] === undefined ? 1 : +match[2];

    if (from === undefined || last === undefined || last >= HOURS_IN_DAY || from > last || step < 1) {
      return null;
    }

    for (let hour = from; hour <= last; hour += step) {
      hours.add(hour);
    }
  }

  return [...hours].sort((left, right) => left - right);
}

/**
 * The time zone of the machine, for the cron patterns — the quiet hours are its local hours
 *
 * @returns {string}
 */
export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * The quiet hours of the environment
 *
 * @param {ConfigService<IEnv, true>} configService
 *
 * @returns {IQuietHours}
 */
export function quietHoursOf(configService: ConfigService<IEnv, true>): IQuietHours {
  return {
    start: configService.get('QUIET_HOURS_START', { infer: true }),
    end: configService.get('QUIET_HOURS_END', { infer: true })
  };
}
