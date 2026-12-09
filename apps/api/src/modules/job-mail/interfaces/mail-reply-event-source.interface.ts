import type { MailReplyKindEnum } from '@job-agent/shared';

/**
 * What the event of a reply is written from: the reply as the LLM read it, the e-mail and its application
 */
export interface IMailReplyEventSource {
  /**
   * Application the reply is tied to
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * Row of the e-mail
   *
   * @var {number}
   */
  readonly jobMailMessageId: number;

  /**
   * What they answered
   *
   * @var {MailReplyKindEnum}
   */
  readonly kind: MailReplyKindEnum;

  /**
   * One sentence of what they said
   *
   * @var {string}
   */
  readonly summary: string;

  /**
   * Day the e-mail sets, `YYYY-MM-DD`; null when none
   *
   * @var {string | null}
   */
  readonly eventDate: string | null;

  /**
   * When the mailbox received the e-mail
   *
   * @var {Date}
   */
  readonly receivedAt: Date;
}
