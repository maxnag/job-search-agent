import type { JobMailMessageStatusEnum, MailReplyKindEnum } from '@job-agent/shared';

/**
 * A reply about an application as it is stored: what the LLM read from it and how it was decided
 */
export interface IMailReplyRow {
  /**
   * Row of the e-mail
   *
   * @var {number}
   */
  readonly jobMailMessageId: number;

  /**
   * Key of the e-mail: its `Message-ID`, `<provider>:<provider id>` when it has none
   *
   * @var {string}
   */
  readonly messageKey: string;

  /**
   * How its reading ended
   *
   * @var {JobMailMessageStatusEnum}
   */
  readonly status: JobMailMessageStatusEnum;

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
   * Day the e-mail sets, `YYYY-MM-DD`; null when none
   *
   * @var {string | null}
   */
  readonly eventDate: string | null;

  /**
   * Domain of the sender
   *
   * @var {string}
   */
  readonly senderDomain: string;

  /**
   * When the mailbox received it
   *
   * @var {Date}
   */
  readonly receivedAt: Date;

  /**
   * The application it is tied to, null when none
   *
   * @var {number | null}
   */
  readonly applicationId: number | null;

  /**
   * True once the owner tied, set aside or untied it
   *
   * @var {boolean}
   */
  readonly byOwner: boolean;
}

/**
 * How a reply was decided
 */
export interface IMailReplyDecision {
  /**
   * The new status of the e-mail
   *
   * @var {JobMailMessageStatusEnum}
   */
  readonly status: JobMailMessageStatusEnum;

  /**
   * The application it is tied to, null when none
   *
   * @var {number | null}
   */
  readonly applicationId: number | null;

  /**
   * True when the owner decided it
   *
   * @var {boolean}
   */
  readonly byOwner: boolean;

  /**
   * True when the next reading of the mailbox archives it
   *
   * @var {boolean}
   */
  readonly archiveDue: boolean;
}

/**
 * A decided reply still in the inbox
 */
export interface IMailArchiveDue {
  /**
   * Row of the e-mail
   *
   * @var {number}
   */
  readonly jobMailMessageId: number;

  /**
   * Key of the e-mail: its `Message-ID`, `<provider>:<provider id>` when it has none
   *
   * @var {string}
   */
  readonly messageKey: string;

  /**
   * Id of the e-mail in the mailbox of the provider when it was read
   *
   * @var {string}
   */
  readonly providerId: string;
}

/**
 * The stored replies tied to no single application, with the number of all of them
 */
export interface IMailReplyRows {
  /**
   * Number of all of them
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * The replies, the latest first
   *
   * @var {IMailReplyRow[]}
   */
  readonly replies: IMailReplyRow[];
}
