import { describe, expect, it } from 'vitest';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { vacancyActionBodySchema } from './vacancy-action-body.schema.js';

describe('vacancyActionBodySchema', () => {
  it.each([
    ['a choice alone', { kind: VacancyActionKindEnum.SKIPPED }],
    ['applied alone', { kind: VacancyActionKindEnum.APPLIED }],
    [
      'applied with the channel and the profile',
      { kind: VacancyActionKindEnum.APPLIED, channel: ApplicationChannelEnum.EMAIL, profile_id: 3 }
    ]
  ])('takes %s', (_case, body) => {
    expect(vacancyActionBodySchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ['a channel with another choice', { kind: VacancyActionKindEnum.INTERESTED, channel: ApplicationChannelEnum.FORM }],
    ['a profile with another choice', { kind: VacancyActionKindEnum.SKIPPED, profile_id: 3 }]
  ])('refuses %s, the error on the choice', (_case, body) => {
    const parsed = vacancyActionBodySchema.safeParse(body);

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(['kind']);
  });

  it.each([
    ['an unknown channel', { kind: VacancyActionKindEnum.APPLIED, channel: 'ats' }],
    ['a profile id of zero', { kind: VacancyActionKindEnum.APPLIED, profile_id: 0 }],
    ['a fractional profile id', { kind: VacancyActionKindEnum.APPLIED, profile_id: 1.5 }],
    ['an unknown choice', { kind: 'rejected' }]
  ])('refuses %s', (_case, body) => {
    expect(vacancyActionBodySchema.safeParse(body).success).toBe(false);
  });
});
