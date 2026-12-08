import { ApplicationStatusEnum, MailReplyKindEnum } from '@job-agent/shared';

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
