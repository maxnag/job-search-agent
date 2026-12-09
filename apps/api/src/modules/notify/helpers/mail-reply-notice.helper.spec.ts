import { describe, expect, it } from 'vitest';

import { ApplicationStatusEnum, JobMailMessageStatusEnum, MailReplyKindEnum, VacancyStageEnum } from '@job-agent/shared';

import type { IMailReplyJob } from '../../vacancies/interfaces/mail-reply-job.interface.js';
import type { IVacancyNotice } from '../interfaces/vacancy-notice.interface.js';
import { formatMailReplaySummary, formatMailReplyNotice } from './mail-reply-notice.helper.js';

/**
 * The vacancy of a fictional application
 *
 * @param {Partial<IVacancyNotice>} changes
 *
 * @returns {IVacancyNotice}
 */
function vacancy(changes: Partial<IVacancyNotice> = {}): IVacancyNotice {
  return {
    vacancyId: 7,
    title: 'Backend <Developer>',
    company: 'Northwind & Co',
    city: null,
    country: 'IL',
    workMode: null,
    url: 'https://careers.example.com/jobs/7',
    textURL: null,
    stage: VacancyStageEnum.EXTRACTED,
    verdict: null,
    reasons: [],
    ...changes
  };
}

/**
 * A reply job
 *
 * @param {Partial<IMailReplyJob>} changes
 *
 * @returns {IMailReplyJob}
 */
function reply(changes: Partial<IMailReplyJob> = {}): IMailReplyJob {
  return {
    job_mail_message_id: 90,
    mail_status: JobMailMessageStatusEnum.PROCESSED,
    kind: MailReplyKindEnum.INTERVIEW,
    status: ApplicationStatusEnum.INTERVIEW,
    company: 'Northwind & Co',
    summary: 'Invited to a <call>',
    event_date: '2026-12-08',
    vacancy_id: 7,
    fitting_vacancy_ids: [],
    ...changes
  };
}

describe('formatMailReplyNotice', () => {
  it('names the application, what they said, the day and the status written — escaped, no buttons', () => {
    expect(formatMailReplyNotice(reply(), vacancy(), [])).toBe(
      [
        '📞 Interview',
        '<b>7 Backend &lt;Developer&gt;</b> · Northwind &amp; Co',
        'Invited to a &lt;call&gt;',
        '📅 2026-12-08',
        'Status set: interview'
      ].join('\n')
    );
  });

  it('says the status did not change for a reply that names none', () => {
    expect(formatMailReplyNotice(reply({ kind: MailReplyKindEnum.OTHER, status: null, event_date: null }), vacancy(), [])).toBe(
      ['✉️ Reply', '<b>7 Backend &lt;Developer&gt;</b> · Northwind &amp; Co', 'Invited to a &lt;call&gt;', 'Status not changed'].join('\n')
    );
  });

  it('says a reply tied to no application waits in the inbox and in the web, by the company the e-mail names', () => {
    expect(
      formatMailReplyNotice(
        reply({ mail_status: JobMailMessageStatusEnum.UNMATCHED, kind: MailReplyKindEnum.RECEIVED, status: null, event_date: null }),
        undefined,
        []
      )
    ).toBe(
      [
        '📨 Application received from <b>Northwind &amp; Co</b>',
        'Invited to a &lt;call&gt;',
        '⚠️ Not tied to an application — it waits in the inbox and in the web: Applications → Unmatched mail.'
      ].join('\n')
    );
  });

  it('says a reply set aside is about no application and archived', () => {
    expect(
      formatMailReplyNotice(
        reply({ mail_status: JobMailMessageStatusEnum.DISMISSED, kind: MailReplyKindEnum.OTHER, status: null }),
        undefined,
        []
      )
    ).toBe(
      ['✉️ Reply from <b>Northwind &amp; Co</b>', 'Invited to a &lt;call&gt;', '📅 2026-12-08', 'About no application — archived.'].join(
        '\n'
      )
    );
  });

  it('lists the applications it may be about when the e-mail did not pick one', () => {
    const text = formatMailReplyNotice(
      reply({ mail_status: JobMailMessageStatusEnum.UNMATCHED, kind: MailReplyKindEnum.REJECTED, status: null, event_date: null }),
      undefined,
      [vacancy(), vacancy({ vacancyId: 8, title: 'Data Engineer' })]
    );

    expect(text.split('\n')).toEqual([
      '🚫 Rejected from <b>Northwind &amp; Co</b>',
      'Invited to a &lt;call&gt;',
      '⚠️ Not tied to an application — it waits in the inbox and in the web: Applications → Unmatched mail.',
      'Applications it may be about:',
      '• <b>7 Backend &lt;Developer&gt;</b> · Northwind &amp; Co',
      '• <b>8 Data Engineer</b> · Northwind &amp; Co'
    ]);
  });

  it.each([
    [MailReplyKindEnum.ASSIGNMENT, '📝 Assignment'],
    [MailReplyKindEnum.OFFER, '🎉 Offer']
  ])('heads a %s reply as %s', (kind, header) => {
    expect(formatMailReplyNotice(reply({ kind }), vacancy(), []).split('\n')[0]).toBe(header);
  });
});

describe('formatMailReplaySummary', () => {
  it('counts the replies, the statuses written and the replies without an application', () => {
    expect(formatMailReplaySummary({ replies: 16, events: 15, unmatched: 1 })).toBe(
      [
        '📬 Mailbox read again',
        'Replies: 16',
        'Statuses written: 15',
        'Without an application: 1',
        'See the history of each application in the web.'
      ].join('\n')
    );
  });
});
