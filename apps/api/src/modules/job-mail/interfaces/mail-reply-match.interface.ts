import type { SourceFetchModeEnum } from '@job-agent/shared';

/**
 * An application a reply may be about: opened before the e-mail came, with its vacancy and the source of the vacancy
 */
export interface IMailReplyCandidate {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * Company of the vacancy
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Key of the company — its normalized name, the part of the dedup key before the separator
   *
   * @var {string}
   */
  readonly companyKey: string;

  /**
   * Title of the vacancy
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Address of the vacancy
   *
   * @var {string}
   */
  readonly vacancyURL: string;

  /**
   * Address of the source of the vacancy
   *
   * @var {string}
   */
  readonly sourceURL: string;

  /**
   * How the source is read — a job alert source names a sender, never the company
   *
   * @var {SourceFetchModeEnum}
   */
  readonly sourceFetchMode: SourceFetchModeEnum;

  /**
   * When the application was opened
   *
   * @var {Date}
   */
  readonly appliedAt: Date;
}

/**
 * What tells the application of a reply: the e-mail's sender and what the LLM read from its body
 */
export interface IMailReplyClues {
  /**
   * Company the e-mail names, null when it names none
   *
   * @var {string | null}
   */
  readonly company: string | null;

  /**
   * Position the e-mail names, null when it names none
   *
   * @var {string | null}
   */
  readonly position: string | null;

  /**
   * Display name of the sender
   *
   * @var {string | null}
   */
  readonly senderName: string | null;

  /**
   * Domain of the sender, lower case
   *
   * @var {string}
   */
  readonly senderDomain: string;

  /**
   * Key of the company the owner tied a reply from this sender domain to before, null when none
   *
   * @var {string | null}
   */
  readonly learnedCompanyKey: string | null;

  /**
   * When the mailbox received the e-mail
   *
   * @var {Date}
   */
  readonly receivedAt: Date;

  /**
   * How far from the e-mail an application counts as recent, in milliseconds
   *
   * @var {number}
   */
  readonly windowMs: number;
}

/**
 * The application a reply is about — or none, with the applications that fitted when the clues did not pick one
 */
export interface IMailReplyMatch {
  /**
   * The application found, null when none or more than one fits
   *
   * @var {IMailReplyCandidate | null}
   */
  readonly application: IMailReplyCandidate | null;

  /**
   * Every application of the company the clues point at; more than one when the position did not pick one
   *
   * @var {readonly IMailReplyCandidate[]}
   */
  readonly fitting: readonly IMailReplyCandidate[];
}

/**
 * A sender domain a reply tied to an application came from
 */
export interface IRepliedDomain {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * Domain of the sender, as stored
   *
   * @var {string}
   */
  readonly senderDomain: string;
}
