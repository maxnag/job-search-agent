import { describe, expect, it } from 'vitest';

import { MailReplyDecisionEnum } from './mail-reply-decision.enum';
import { validateMailReplyForm } from './mail-reply-form.validator';

describe('validateMailReplyForm', () => {
  it.each([
    ['digits', '40'],
    ['a number', 40],
    ['digits after the # of the buttons', '#40'],
    ['digits with spaces around', ' 40 ']
  ])('takes a tie with the vacancy ID given as %s', (_case, vacancy) => {
    expect(validateMailReplyForm({ job_mail_message_id: '9', decision: MailReplyDecisionEnum.BIND, vacancy })).toEqual({
      ok: true,
      fields: { job_mail_message_id: 9, decision: 'bind', vacancy: { vacancy_id: 40 } }
    });
  });

  it.each([
    ['https', 'https://jobs.board.example/northwind/8'],
    ['http', 'http://jobs.board.example/northwind/8']
  ])('takes a tie with the link of the vacancy over %s', (_case, url) => {
    expect(validateMailReplyForm({ job_mail_message_id: '9', decision: MailReplyDecisionEnum.BIND, vacancy: ` ${url} ` })).toEqual({
      ok: true,
      fields: { job_mail_message_id: 9, decision: 'bind', vacancy: { url } }
    });
  });

  it('takes a link of 2000 characters', () => {
    const url = `https://jobs.board.example/${'a'.repeat(2000 - 'https://jobs.board.example/'.length)}`;

    expect(validateMailReplyForm({ job_mail_message_id: '9', decision: MailReplyDecisionEnum.BIND, vacancy: url })).toMatchObject({
      ok: true
    });
  });

  it.each([MailReplyDecisionEnum.DISMISS, MailReplyDecisionEnum.UNBIND])('takes %s without a vacancy', decision => {
    expect(validateMailReplyForm({ job_mail_message_id: '9', decision })).toEqual({
      ok: true,
      fields: { job_mail_message_id: 9, decision }
    });
  });

  it.each([
    ['empty', ''],
    ['none', undefined],
    ['zero', '0'],
    ['a fraction', '4.5'],
    ['a word', 'forty'],
    ['a link of another scheme', 'ftp://jobs.board.example/northwind/8'],
    ['a link without a scheme', 'jobs.board.example/northwind/8'],
    ['a link of 2001 characters', `https://jobs.board.example/${'a'.repeat(2001 - 'https://jobs.board.example/'.length)}`]
  ])('asks for the vacancy ID or link of a tie when it is %s', (_case, vacancy) => {
    expect(validateMailReplyForm({ job_mail_message_id: '9', decision: MailReplyDecisionEnum.BIND, vacancy })).toEqual({
      ok: false,
      error: 'vacancyInvalid'
    });
  });

  it.each([
    ['an unknown decision', { job_mail_message_id: '9', decision: 'delete' }],
    ['no reply', { decision: MailReplyDecisionEnum.DISMISS }]
  ])('fails %s', (_case, fields) => {
    expect(validateMailReplyForm(fields)).toEqual({ ok: false, error: 'failed' });
  });
});
