import type { ApplicationStatusEnum } from '@job-agent/shared';

import type { JobMailMessageInsertType } from './job-mail-message-row.interface.js';
import type { IJobMailHeaders } from './job-mail-message.interface.js';
import type { IJobMailbox } from './job-mail-provider.interface.js';
import type { IMailReplyMatch } from './mail-reply-match.interface.js';
import type { IMailReply } from './mail-reply.interface.js';

/**
 * One reply about an application to read
 */
export interface IMailReplyRequest {
  /**
   * The mailbox that listed it
   *
   * @var {IJobMailbox}
   */
  readonly jobMailbox: IJobMailbox;

  /**
   * Headers of the e-mail
   *
   * @var {IJobMailHeaders}
   */
  readonly headers: IJobMailHeaders;

  /**
   * Row of the e-mail as the reading builds it, without what the reply adds
   *
   * @var {JobMailMessageInsertType}
   */
  readonly row: JobMailMessageInsertType;

  /**
   * True when the mailbox is read again — the owner gets one summary instead of a message per reply
   *
   * @var {boolean}
   */
  readonly replay: boolean;
}

/**
 * What reading one reply did
 */
export interface IMailReplyOutcome {
  /**
   * True when the reply was read and recorded; false when it failed for good and was recorded as `failed`
   *
   * @var {boolean}
   */
  readonly processed: boolean;

  /**
   * True when its application was found
   *
   * @var {boolean}
   */
  readonly matched: boolean;

  /**
   * Status written into the application, null when none was written
   *
   * @var {ApplicationStatusEnum | null}
   */
  readonly status: ApplicationStatusEnum | null;

  /**
   * True when the e-mail is archived now; false for one that failed or waits for the owner in the inbox
   *
   * @var {boolean}
   */
  readonly archive: boolean;
}

/**
 * What a reply would do, for a dry run
 */
export interface IMailReplyPreview {
  /**
   * What the e-mail says
   *
   * @var {IMailReply}
   */
  readonly reply: IMailReply;

  /**
   * The application found, and the ones that fitted
   *
   * @var {IMailReplyMatch}
   */
  readonly match: IMailReplyMatch;

  /**
   * Status it would write, null when none
   *
   * @var {ApplicationStatusEnum | null}
   */
  readonly status: ApplicationStatusEnum | null;
}
