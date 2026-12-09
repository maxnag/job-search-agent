import { describe, expect, it } from 'vitest';

import { mailReplyBindBodySchema } from './mail-reply-bind-body.schema.js';

describe('mailReplyBindBodySchema', () => {
  it('takes the id of a vacancy and gives it in camelCase', () => {
    expect(mailReplyBindBodySchema.parse({ vacancy_id: 40 })).toEqual({ vacancyId: 40 });
  });

  it.each([
    ['no vacancy', {}],
    ['an id of zero', { vacancy_id: 0 }],
    ['a negative id', { vacancy_id: -4 }],
    ['a fraction', { vacancy_id: 4.5 }],
    ['an id as text', { vacancy_id: '40' }]
  ])('refuses %s', (_case, body) => {
    expect(mailReplyBindBodySchema.safeParse(body).success).toBe(false);
  });
});
