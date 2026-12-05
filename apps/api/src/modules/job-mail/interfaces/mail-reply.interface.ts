import type { MailReplyKindEnum } from '@job-agent/shared';

/**
 * What a reply about an application says, as the LLM read it and code clipped it
 */
export interface IMailReply {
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
   * What they answered
   *
   * @var {MailReplyKindEnum}
   */
  readonly kind: MailReplyKindEnum;

  /**
   * Day of the call, meeting or deadline the e-mail sets, `YYYY-MM-DD`; null when none
   *
   * @var {string | null}
   */
  readonly eventDate: string | null;

  /**
   * One sentence of what they said
   *
   * @var {string}
   */
  readonly summary: string;
}
