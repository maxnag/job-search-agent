import { JobMailMessageStatusEnum, MailReplyKindEnum } from '@job-agent/shared';

import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import type { IMailReplaySummaryJob } from '../../vacancies/interfaces/mail-replay-summary-job.interface.js';
import type { IMailReplyJob } from '../../vacancies/interfaces/mail-reply-job.interface.js';
import type { IVacancyNotice } from '../interfaces/vacancy-notice.interface.js';
import { escapeHTML, vacancyTitleHTML } from './vacancy-card.helper.js';

/**
 * Header of a reply notice by what they answered
 *
 * @type {Readonly<Record<MailReplyKindEnum, string>>}
 */
const KIND_HEADERS: Readonly<Record<MailReplyKindEnum, string>> = {
  [MailReplyKindEnum.RECEIVED]: '📨 Application received',
  [MailReplyKindEnum.REJECTED]: '🚫 Rejected',
  [MailReplyKindEnum.INTERVIEW]: '📞 Interview',
  [MailReplyKindEnum.ASSIGNMENT]: '📝 Assignment',
  [MailReplyKindEnum.OFFER]: '🎉 Offer',
  [MailReplyKindEnum.OTHER]: '✉️ Reply'
};

/**
 * Id, title and company of a vacancy on one line
 *
 * @param {IVacancyNotice} vacancy
 *
 * @returns {string}
 */
function vacancyLine(vacancy: IVacancyNotice): string {
  return `${vacancyTitleHTML(vacancy)} · ${escapeHTML(clipText(vacancy.company, VACANCY_FIELD_LIMITS.company))}`;
}

/**
 * Message about a reply to an application, no buttons: what they answered, the application and the status written —
 * or that it is not tied, waits in the web and in the inbox, with the applications that fitted; or that it is about no
 * application
 *
 * @param {IMailReplyJob} reply
 * @param {IVacancyNotice | undefined} vacancy The vacancy of the application found
 * @param {readonly IVacancyNotice[]} fitting The vacancies of the applications that fitted
 *
 * @returns {string}
 */
export function formatMailReplyNotice(
  reply: IMailReplyJob,
  vacancy: IVacancyNotice | undefined,
  fitting: readonly IVacancyNotice[]
): string {
  const company = escapeHTML(clipText(reply.company, VACANCY_FIELD_LIMITS.company));
  const day = reply.event_date ? [`📅 ${escapeHTML(reply.event_date)}`] : [];
  const summary = escapeHTML(reply.summary);

  if (vacancy) {
    const status = reply.status ? `Status set: ${escapeHTML(reply.status)}` : 'Status not changed';

    return [KIND_HEADERS[reply.kind], vacancyLine(vacancy), summary, ...day, status].join('\n');
  }

  const header = `${KIND_HEADERS[reply.kind]} from <b>${company}</b>`;

  if (reply.mail_status === JobMailMessageStatusEnum.DISMISSED) {
    return [header, summary, ...day, 'About no application — archived.'].join('\n');
  }

  const candidates =
    fitting.length > 0 ? ['Applications it may be about:', ...fitting.map(candidate => `• ${vacancyLine(candidate)}`)] : [];

  return [
    header,
    summary,
    ...day,
    '⚠️ Not tied to an application — it waits in the inbox and in the web: Applications → Unmatched mail.',
    ...candidates
  ].join('\n');
}

/**
 * Message about reading the mailbox again
 *
 * @param {IMailReplaySummaryJob} summary
 *
 * @returns {string}
 */
export function formatMailReplaySummary(summary: IMailReplaySummaryJob): string {
  return [
    '📬 Mailbox read again',
    `Replies: ${summary.replies}`,
    `Statuses written: ${summary.events}`,
    `Without an application: ${summary.unmatched}`,
    'See the history of each application in the web.'
  ].join('\n');
}
