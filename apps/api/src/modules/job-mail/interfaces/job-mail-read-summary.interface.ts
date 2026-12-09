/**
 * What one reading of the mailbox did
 */
export interface IJobMailReadSummary {
  /**
   * Start of the window: e-mails received earlier are not read
   *
   * @var {Date}
   */
  readonly since: Date;

  /**
   * E-mails in the window
   *
   * @var {number}
   */
  readonly mails: number;

  /**
   * E-mails read now: not read before, or read again by a replay
   *
   * @var {number}
   */
  readonly fresh: number;

  /**
   * Job alerts among the new e-mails whose links were read
   *
   * @var {number}
   */
  readonly alerts: number;

  /**
   * Job alerts that failed for good
   *
   * @var {number}
   */
  readonly failed: number;

  /**
   * Positions the LLM picked in the job alerts
   *
   * @var {number}
   */
  readonly positions: number;

  /**
   * New vacancies
   *
   * @var {number}
   */
  readonly created: number;

  /**
   * Vacancies queued for extraction, the ones whose description is looked up again included
   *
   * @var {number}
   */
  readonly queued: number;

  /**
   * Replies about applications read
   *
   * @var {number}
   */
  readonly replies: number;

  /**
   * Replies whose application was found
   *
   * @var {number}
   */
  readonly matched: number;

  /**
   * Statuses written into applications
   *
   * @var {number}
   */
  readonly statuses: number;

  /**
   * Replies left in the inbox before and tied to an application by this reading
   *
   * @var {number}
   */
  readonly tied: number;

  /**
   * Handled e-mails marked as read, moved to the done folder when one is set
   *
   * @var {number}
   */
  readonly archived: number;
}

/**
 * Which e-mails one reading takes
 */
export interface IJobMailReadOptions {
  /**
   * Width of the window in hours, `JOB_MAIL_LOOKBACK_HOURS` by default
   *
   * @var {number | undefined}
   */
  readonly hours?: number;

  /**
   * Start of the window instead of the hours
   *
   * @var {Date | undefined}
   */
  readonly since?: Date;

  /**
   * Read again every e-mail of the window not handled yet, past `JOB_MAIL_MAX_MESSAGES`; the handled job alerts still
   * in the folder are archived, and the owner gets one summary instead of a message per reply
   *
   * @var {boolean | undefined}
   */
  readonly replay?: boolean;
}
