import type { JobMailKindEnum } from '@job-agent/shared';

import type { ILinkCandidate } from '../../search/interfaces/link-candidate.interface.js';
import type { IJobMailHeaders } from './job-mail-message.interface.js';
import type { IMailReplyPreview } from './mail-reply-outcome.interface.js';

/**
 * One e-mail of a dry run
 */
export interface IJobMailPreviewMessage {
  /**
   * Headers of the e-mail
   *
   * @var {IJobMailHeaders}
   */
  readonly headers: IJobMailHeaders;

  /**
   * Kind told by the LLM
   *
   * @var {JobMailKindEnum}
   */
  readonly kind: JobMailKindEnum;

  /**
   * Links of a job alert in the order of the e-mail; empty for any other kind
   *
   * @var {readonly ILinkCandidate[]}
   */
  readonly links: readonly ILinkCandidate[];

  /**
   * What a reply about an application says and the application it would be written to; null for any other kind
   *
   * @var {IMailReplyPreview | null}
   */
  readonly reply: IMailReplyPreview | null;
}

/**
 * The done folder as the server knows it
 */
export interface IJobMailDoneFolder {
  /**
   * `JOB_MAIL_IMAP_DONE_MAILBOX`, null when not set
   *
   * @var {string | null}
   */
  readonly path: string | null;

  /**
   * True when the server has a folder by that path
   *
   * @var {boolean}
   */
  readonly found: boolean;

  /**
   * Paths of the server that look like it, when it was not found
   *
   * @var {readonly string[]}
   */
  readonly similar: readonly string[];
}

/**
 * What a dry run of the mail reading saw — nothing is stored
 */
export interface IJobMailPreview {
  /**
   * Start of the window: e-mails received earlier are not read
   *
   * @var {Date}
   */
  readonly since: Date;

  /**
   * The e-mails of the window, newest first
   *
   * @var {readonly IJobMailPreviewMessage[]}
   */
  readonly messages: readonly IJobMailPreviewMessage[];

  /**
   * The done folder
   *
   * @var {IJobMailDoneFolder}
   */
  readonly doneFolder: IJobMailDoneFolder;
}
