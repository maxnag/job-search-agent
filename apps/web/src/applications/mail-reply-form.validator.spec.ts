import { describe, expect, it } from 'vitest';

import { MailReplyDecisionEnum } from './mail-reply-decision.enum';
import { validateMailReplyForm } from './mail-reply-form.validator';

describe('validateMailReplyForm', () => {
  it('takes a tie with the vacancy as a number, from text or a number', () => {
    expect(validateMailReplyForm({ job_mail_message_id: '9', decision: MailReplyDecisionEnum.BIND, vacancy_id: '40' })).toEqual({
      ok: true,
      fields: { job_mail_message_id: 9, decision: 'bind', vacancy_id: 40 }
    });
    expect(validateMailReplyForm({ job_mail_message_id: 9, decision: MailReplyDecisionEnum.BIND, vacancy_id: 40 })).toMatchObject({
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
    ['a word', 'forty']
  ])('asks for the vacancy ID of a tie when it is %s', (_case, vacancyId) => {
    expect(validateMailReplyForm({ job_mail_message_id: '9', decision: MailReplyDecisionEnum.BIND, vacancy_id: vacancyId })).toEqual({
      ok: false,
      error: 'vacancyIdInvalid'
    });
  });

  it.each([
    ['an unknown decision', { job_mail_message_id: '9', decision: 'delete' }],
    ['no reply', { decision: MailReplyDecisionEnum.DISMISS }]
  ])('fails %s', (_case, fields) => {
    expect(validateMailReplyForm(fields)).toEqual({ ok: false, error: 'failed' });
  });
});
