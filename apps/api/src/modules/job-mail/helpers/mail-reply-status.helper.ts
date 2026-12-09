import { ApplicationEventSourceEnum, ApplicationStatusEnum, JobMailMessageStatusEnum, MailReplyKindEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import type { IApplicationEventCreate } from '../../applications/interfaces/application-event-create.interface.js';
import type { IMailReplyEventSource } from '../interfaces/mail-reply-event-source.interface.js';
import type { IMailReply } from '../interfaces/mail-reply.interface.js';

/**
 * Status of an application each kind of reply writes; `other` writes none
 *
 * @type {Readonly<Record<MailReplyKindEnum, ApplicationStatusEnum | null>>}
 */
const REPLY_STATUSES: Readonly<Record<MailReplyKindEnum, ApplicationStatusEnum | null>> = {
  [MailReplyKindEnum.RECEIVED]: ApplicationStatusEnum.RESPONDED,
  [MailReplyKindEnum.REJECTED]: ApplicationStatusEnum.REJECTED,
  [MailReplyKindEnum.INTERVIEW]: ApplicationStatusEnum.INTERVIEW,
  [MailReplyKindEnum.ASSIGNMENT]: ApplicationStatusEnum.INTERVIEW,
  [MailReplyKindEnum.OFFER]: ApplicationStatusEnum.OFFER,
  [MailReplyKindEnum.OTHER]: null
};

/**
 * The status a reply writes into its application, null when it writes none
 *
 * @param {MailReplyKindEnum} kind
 *
 * @returns {ApplicationStatusEnum | null}
 */
export function mailReplyStatus(kind: MailReplyKindEnum): ApplicationStatusEnum | null {
  return REPLY_STATUSES[kind];
}

/**
 * Whether a reply is news to the owner, so its application shows as not opened again; the confirmation that the
 * application arrived tells nothing new
 *
 * @param {MailReplyKindEnum} kind
 *
 * @returns {boolean}
 */
export function mailReplyIsNews(kind: MailReplyKindEnum): boolean {
  return kind !== MailReplyKindEnum.RECEIVED;
}

/**
 * The note of the event a reply writes: what they said, and the day they set when there is one
 *
 * @param {string} summary
 * @param {string | null} eventDate
 *
 * @returns {string}
 */
export function mailReplyNote(summary: string, eventDate: string | null): string {
  return eventDate ? `${summary} (${eventDate})` : summary;
}

/**
 * The event a reply writes into its application — on the day the e-mail came, marked as read from the mail; null for a
 * reply that writes no status
 *
 * @param {IMailReplyEventSource} source
 *
 * @returns {IApplicationEventCreate | null}
 */
export function mailReplyEvent(source: IMailReplyEventSource): IApplicationEventCreate | null {
  const status = mailReplyStatus(source.kind);

  if (!status) {
    return null;
  }

  return {
    applicationId: source.applicationId,
    status,
    at: localDay(source.receivedAt),
    note: mailReplyNote(source.summary, source.eventDate),
    source: ApplicationEventSourceEnum.MAIL,
    jobMailMessageId: source.jobMailMessageId,
    unview: mailReplyIsNews(source.kind)
  };
}

/**
 * What becomes of a reply read: `processed` when its application was found; `dismissed` when it is about no
 * application — about a new position, or naming neither a company nor a position; `unmatched` otherwise — it waits for
 * the owner in the inbox
 *
 * @param {Pick<IMailReply, 'kind' | 'company' | 'position'>} reply
 * @param {boolean} matched
 *
 * @returns {JobMailMessageStatusEnum}
 */
export function mailReplyOutcome(reply: Pick<IMailReply, 'kind' | 'company' | 'position'>, matched: boolean): JobMailMessageStatusEnum {
  if (matched) {
    return JobMailMessageStatusEnum.PROCESSED;
  }

  if (reply.kind === MailReplyKindEnum.OTHER || (!reply.company && !reply.position)) {
    return JobMailMessageStatusEnum.DISMISSED;
  }

  return JobMailMessageStatusEnum.UNMATCHED;
}
