import { describe, expect, it } from 'vitest';

import { ApplicationStatusEnum } from '@job-agent/shared';

import { ApplicationEventErrorEnum } from './application-event-error.enum';
import { APPLICATION_NOTE_MAX_LENGTH, localToday, validateApplicationEventForm } from './application-event-form.validator';

const TODAY = '2026-11-29';

describe('localToday', () => {
  it('writes the local day as YYYY-MM-DD', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('validateApplicationEventForm', () => {
  it('takes a status of today with a trimmed note', () => {
    expect(validateApplicationEventForm({ status: 'interview', at: TODAY, note: '  call ' }, TODAY)).toEqual({
      ok: true,
      fields: { status: ApplicationStatusEnum.INTERVIEW, at: TODAY, note: 'call' }
    });
  });

  it('takes a status of a day before without a note', () => {
    expect(validateApplicationEventForm({ status: 'rejected', at: '2026-11-01', note: '   ' }, TODAY)).toEqual({
      ok: true,
      fields: { status: ApplicationStatusEnum.REJECTED, at: '2026-11-01', note: undefined }
    });
  });

  it('takes a note at the limit and refuses one past it', () => {
    const values = { status: 'offer', at: TODAY };

    expect(validateApplicationEventForm({ ...values, note: 'a'.repeat(APPLICATION_NOTE_MAX_LENGTH) }, TODAY).ok).toBe(true);
    expect(validateApplicationEventForm({ ...values, note: 'a'.repeat(APPLICATION_NOTE_MAX_LENGTH + 1) }, TODAY)).toEqual({
      ok: false,
      errors: { note: ApplicationEventErrorEnum.NOTE_TOO_LONG }
    });
  });

  it('refuses tomorrow', () => {
    expect(validateApplicationEventForm({ status: 'offer', at: '2026-11-30', note: null }, TODAY)).toEqual({
      ok: false,
      errors: { at: ApplicationEventErrorEnum.DAY_IN_FUTURE }
    });
  });

  it('names every field that is wrong at once', () => {
    expect(validateApplicationEventForm({ status: null, at: '29.11.2026', note: null }, TODAY)).toEqual({
      ok: false,
      errors: { status: ApplicationEventErrorEnum.STATUS_REQUIRED, at: ApplicationEventErrorEnum.DAY_INVALID }
    });
  });

  it.each([
    ['an unknown status', { status: 'ghosted', at: TODAY, note: null }, 'status'],
    ['a day that does not exist', { status: 'offer', at: '2026-02-30', note: null }, 'at'],
    ['no day', { status: 'offer', at: '', note: null }, 'at']
  ])('refuses %s', (_case, values, field) => {
    const check = validateApplicationEventForm(values, TODAY);

    expect(check.ok).toBe(false);
    expect(Object.keys(check.ok ? {} : check.errors)).toEqual([field]);
  });
});
