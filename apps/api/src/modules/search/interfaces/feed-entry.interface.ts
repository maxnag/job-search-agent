/**
 * One entry of an RSS or Atom feed — the link of a vacancy page with its title
 */
export interface IFeedEntry {
  /**
   * Link of the vacancy page, absolute, on the host of the feed
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Title of the entry
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * When the entry was published, null when the feed does not say or the date is broken
   *
   * @var {Date | null}
   */
  readonly publishedAt: Date | null;
}
