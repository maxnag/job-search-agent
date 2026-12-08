import { describe, expect, it } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import {
  activeHours,
  cronHours,
  cycleDivisors,
  dividesCycle,
  everyHoursPattern,
  everyMinutesPattern,
  isQuietHour,
  localTimeZone,
  quietHoursOf
} from './day-schedule.helper.js';

const NIGHT = { start: 21, end: 7 };

describe('activeHours', () => {
  it('runs from the end of the quiet hours to the hour before they start', () => {
    expect(activeHours(NIGHT)).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it('crosses midnight when the quiet hours fall inside one day', () => {
    expect(activeHours({ start: 2, end: 22 })).toEqual([22, 23, 0, 1]);
  });

  it('runs every hour when the quiet hours start where they end', () => {
    expect(activeHours({ start: 5, end: 5 })).toHaveLength(24);
  });
});

describe('isQuietHour', () => {
  it.each([
    [21, true],
    [0, true],
    [6, true],
    [7, false],
    [20, false]
  ])('tells %i as quiet: %s', (hour, quiet) => {
    expect(isQuietHour(hour, NIGHT)).toBe(quiet);
  });
});

describe('dividesCycle / cycleDivisors', () => {
  it.each([
    [30, 60, true],
    [60, 60, true],
    [7, 60, false],
    [0, 60, false],
    [120, 60, false],
    [3, 24, true],
    [5, 24, false]
  ])('%i divides %i: %s', (step, cycle, divides) => {
    expect(dividesCycle(step, cycle)).toBe(divides);
  });

  it('names the steps that divide a day', () => {
    expect(cycleDivisors(24)).toEqual([1, 2, 3, 4, 6, 8, 12, 24]);
  });
});

describe('everyMinutesPattern', () => {
  it('runs every few minutes in the active hours only', () => {
    expect(everyMinutesPattern(30, NIGHT)).toBe('*/30 7,8,9,10,11,12,13,14,15,16,17,18,19,20 * * *');
  });

  it('runs on the hour for an interval of an hour', () => {
    expect(everyMinutesPattern(60, { start: 23, end: 21 })).toBe('0 21,22 * * *');
  });

  it('refuses minutes that do not divide an hour', () => {
    expect(() => everyMinutesPattern(7, NIGHT)).toThrow('SCHEDULE_INTERVAL_INVALID: 7 minutes');
  });
});

describe('everyHoursPattern', () => {
  it('runs every few hours from the end of the quiet hours', () => {
    expect(everyHoursPattern(3, NIGHT)).toBe('0 7,10,13,16,19 * * *');
  });

  it('runs once a day at the end of the quiet hours for a day long interval', () => {
    expect(everyHoursPattern(24, NIGHT)).toBe('0 7 * * *');
  });

  it('refuses hours that do not divide a day', () => {
    expect(() => everyHoursPattern(5, NIGHT)).toThrow('SCHEDULE_INTERVAL_INVALID: 5 hours');
  });
});

describe('cronHours', () => {
  it.each([
    ['0 9 * * 1', [9]],
    ['0 0 9 * * 1', [9]],
    ['*/30 6-8,22 * * *', [6, 7, 8, 22]],
    ['0 */6 * * *', [0, 6, 12, 18]],
    ['0 20/2 * * *', [20, 22]]
  ])('reads the hours of %j', (pattern, hours) => {
    expect(cronHours(pattern)).toEqual(hours);
  });

  it('reads every hour of a star', () => {
    expect(cronHours('0 * * * *')).toHaveLength(24);
  });

  it.each(['0 9 * *', '0 MON * * *', '0 25 * * *', '0 9-7 * * *', '0 */0 * * *', '@daily'])('gives up on %j', pattern => {
    expect(cronHours(pattern)).toBeNull();
  });
});

describe('localTimeZone / quietHoursOf', () => {
  it('names the time zone of the machine', () => {
    expect(localTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it('reads the quiet hours of the environment', () => {
    expect(quietHoursOf(createConfigMock({ QUIET_HOURS_START: 22, QUIET_HOURS_END: 6 }))).toEqual({ start: 22, end: 6 });
  });
});
