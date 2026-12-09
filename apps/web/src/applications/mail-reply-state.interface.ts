import type { MailReplyErrorEnum } from './mail-reply-error.enum';

/**
 * What a decision about a reply shows after sending
 */
export interface IMailReplyState {
  /**
   * Why it was not stored, none when it was
   *
   * @var {MailReplyErrorEnum | undefined}
   */
  readonly error?: MailReplyErrorEnum;

  /**
   * Request id of a failure of the API — shown under the error
   *
   * @var {string | undefined}
   */
  readonly requestId?: string;
}
