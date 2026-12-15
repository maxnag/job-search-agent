import { describe, expect, it } from 'vitest';

import { mailReplyBindBodySchema } from './mail-reply-bind-body.schema.js';

describe('mailReplyBindBodySchema', () => {
  it('takes the id of a vacancy and gives it in camelCase', () => {
    expect(mailReplyBindBodySchema.parse({ vacancy_id: 40 })).toEqual({ vacancyId: 40 });
  });

  it('takes the link of a vacancy, trimmed and without its fragment', () => {
    expect(mailReplyBindBodySchema.parse({ url: ' https://jobs.board.example/northwind/8?ref=mail#apply ' })).toEqual({
      url: 'https://jobs.board.example/northwind/8?ref=mail'
    });
  });

  it('takes a link of 2000 characters', () => {
    const url = `https://jobs.board.example/${'a'.repeat(2000 - 'https://jobs.board.example/'.length)}`;

    expect(mailReplyBindBodySchema.parse({ url })).toEqual({ url });
  });

  it.each([
    ['no vacancy', {}],
    ['both an id and a link', { vacancy_id: 40, url: 'https://jobs.board.example/northwind/8' }],
    ['a field it does not know', { vacancy_id: 40, title: 'Data Engineer' }],
    ['a link of another scheme', { url: 'ftp://jobs.board.example/northwind/8' }],
    ['a link without a scheme', { url: 'jobs.board.example/northwind/8' }],
    ['a link of 2001 characters', { url: `https://jobs.board.example/${'a'.repeat(2001 - 'https://jobs.board.example/'.length)}` }],
    ['an id of zero', { vacancy_id: 0 }],
    ['a negative id', { vacancy_id: -4 }],
    ['a fraction', { vacancy_id: 4.5 }],
    ['an id as text', { vacancy_id: '40' }]
  ])('refuses %s', (_case, body) => {
    expect(mailReplyBindBodySchema.safeParse(body).success).toBe(false);
  });
});
