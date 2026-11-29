import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationStatusEnum } from '@job-agent/shared';

import { applicationEventBodySchema } from './application-event-body.schema.js';

describe('applicationEventBodySchema', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 23, 30));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('takes a status of today, the local day of the owner', () => {
    expect(applicationEventBodySchema.parse({ status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-29' })).toEqual({
      status: ApplicationStatusEnum.INTERVIEW,
      at: '2026-11-29',
      note: undefined
    });
  });

  it('takes a status of a day before', () => {
    expect(applicationEventBodySchema.safeParse({ status: ApplicationStatusEnum.REJECTED, at: '2026-10-01' }).success).toBe(true);
  });

  it('refuses tomorrow', () => {
    expect(applicationEventBodySchema.safeParse({ status: ApplicationStatusEnum.OFFER, at: '2026-11-30' }).success).toBe(false);
  });

  it('trims the note and drops an empty one', () => {
    expect(applicationEventBodySchema.parse({ status: ApplicationStatusEnum.OFFER, at: '2026-11-29', note: '  by phone ' }).note).toBe(
      'by phone'
    );
    expect(applicationEventBodySchema.parse({ status: ApplicationStatusEnum.OFFER, at: '2026-11-29', note: '   ' }).note).toBeUndefined();
  });

  it('takes a note of 2000 characters and refuses one longer', () => {
    const body = { status: ApplicationStatusEnum.OFFER, at: '2026-11-29' };

    expect(applicationEventBodySchema.safeParse({ ...body, note: 'a'.repeat(2000) }).success).toBe(true);
    expect(applicationEventBodySchema.safeParse({ ...body, note: 'a'.repeat(2001) }).success).toBe(false);
  });

  it.each([
    ['an unknown status', { status: 'ghosted', at: '2026-11-29' }],
    ['a day with time', { status: ApplicationStatusEnum.OFFER, at: '2026-11-29T10:00:00Z' }],
    ['a day that does not exist', { status: ApplicationStatusEnum.OFFER, at: '2026-02-30' }],
    ['no day', { status: ApplicationStatusEnum.OFFER }]
  ])('refuses %s', (_case, body) => {
    expect(applicationEventBodySchema.safeParse(body).success).toBe(false);
  });
});
