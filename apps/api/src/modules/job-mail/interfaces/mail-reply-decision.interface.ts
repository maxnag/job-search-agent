import type { IMailReplyCandidate } from './mail-reply-match.interface.js';
import type { IMailReplyRow } from './mail-reply-row.interface.js';

/**
 * What a reply says about its sender and its application, for the match
 */
export interface IMailReplyMatchInput {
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
   * Display name of the sender, null when unknown — it is never stored
   *
   * @var {string | null}
   */
  readonly senderName: string | null;

  /**
   * Domain of the sender
   *
   * @var {string}
   */
  readonly senderDomain: string;

  /**
   * When the mailbox received the e-mail
   *
   * @var {Date}
   */
  readonly receivedAt: Date;
}

/**
 * A reply tied to no single application with the applications of the company it points at
 */
export interface IUnmatchedMailReply {
  /**
   * The reply
   *
   * @var {IMailReplyRow}
   */
  readonly reply: IMailReplyRow;

  /**
   * The applications that fit it
   *
   * @var {readonly IMailReplyCandidate[]}
   */
  readonly fitting: readonly IMailReplyCandidate[];
}

/**
 * The replies tied to no single application, with the number of all of them
 */
export interface IUnmatchedMailReplies {
  /**
   * Number of all of them
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * The replies, the latest first
   *
   * @var {readonly IUnmatchedMailReply[]}
   */
  readonly replies: readonly IUnmatchedMailReply[];
}
