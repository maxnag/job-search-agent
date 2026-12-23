/**
 * A page the owner copied: its tab at the moment of the paste, and the text
 */
export interface IPastedPage {
  /**
   * Address of the tab
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Title of the tab
   *
   * @var {string}
   */
  readonly pageTitle: string;

  /**
   * The copied text
   *
   * @var {string}
   */
  readonly text: string;
}
