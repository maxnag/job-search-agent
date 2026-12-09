import type { MailReplyKindEnum } from './mail-reply-kind.enum.js';

/**
 * An application a reply may be about: of the company the reply points at
 */
export interface IMailReplyFitting {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly application_id: number;

  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancy_id: number;

  /**
   * Title of the vacancy
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Company of the vacancy
   *
   * @var {string}
   */
  readonly company: string;
}

/**
 * A reply about an application that code tied to no single application, as the LLM read it
 */
export interface IMailReplyListItem {
  /**
   * Row of the e-mail
   *
   * @var {number}
   */
  readonly job_mail_message_id: number;

  /**
   * What they answered
   *
   * @var {MailReplyKindEnum}
   */
  readonly kind: MailReplyKindEnum;

  /**
   * Company the e-mail names, null when none
   *
   * @var {string | null}
   */
  readonly company: string | null;

  /**
   * Position the e-mail names, null when none
   *
   * @var {string | null}
   */
  readonly position: string | null;

  /**
   * One sentence of what they said
   *
   * @var {string | null}
   */
  readonly summary: string | null;

  /**
   * Day of the call, meeting or deadline the e-mail sets, `YYYY-MM-DD`; null when none
   *
   * @var {string | null}
   */
  readonly event_date: string | null;

  /**
   * Domain of the sender
   *
   * @var {string}
   */
  readonly sender_domain: string;

  /**
   * When the mailbox received it, ISO 8601
   *
   * @var {string}
   */
  readonly received_at: string;

  /**
   * The `Message-ID` header, to find the e-mail in the mailbox; null when it has none
   *
   * @var {string | null}
   */
  readonly message_id: string | null;

  /**
   * The applications of the company the reply points at
   *
   * @var {readonly IMailReplyFitting[]}
   */
  readonly fitting: readonly IMailReplyFitting[];
}

/**
 * Answer of `GET /api/mail-replies`
 */
export interface IMailReplyList {
  /**
   * Number of the replies tied to no application
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * The replies, the latest first
   *
   * @var {readonly IMailReplyListItem[]}
   */
  readonly mail_replies: readonly IMailReplyListItem[];
}

/**
 * Answer of `GET /api/mail-replies/count`
 */
export interface IMailReplyCount {
  /**
   * Number of the replies tied to no application
   *
   * @var {number}
   */
  readonly total: number;
}
