/**
 * One vacancy of the plain text of a job alert, as the alert writes it
 */
export interface IJobAlertCard {
  /**
   * Canonical URL of the vacancy, without tracking
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Job title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Hiring company
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Place line: city, region, work mode — empty when the card has none
   *
   * @var {string}
   */
  readonly place: string;
}

/**
 * The cards of the plain text of a job alert and the blocks that looked like cards but did not match the format
 */
export interface IJobAlertCards {
  /**
   * Cards read, one per URL, mail order
   *
   * @var {readonly IJobAlertCard[]}
   */
  readonly cards: readonly IJobAlertCard[];

  /**
   * Blocks with a vacancy link whose lines did not match the format
   *
   * @var {number}
   */
  readonly malformed: number;
}
