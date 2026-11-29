/**
 * Contacts of the owner as one resume version gives them: e-mail, phone and links found by code in its text, name and
 * city read by the LLM. Never written to a log
 */
export interface IResumeContacts {
  /**
   * Full name
   *
   * @var {string | null}
   */
  readonly name: string | null;

  /**
   * E-mail address
   *
   * @var {string | null}
   */
  readonly email: string | null;

  /**
   * Phone number
   *
   * @var {string | null}
   */
  readonly phone: string | null;

  /**
   * City
   *
   * @var {string | null}
   */
  readonly city: string | null;

  /**
   * LinkedIn profile
   *
   * @var {string | null}
   */
  readonly linkedin: string | null;

  /**
   * GitHub profile
   *
   * @var {string | null}
   */
  readonly github: string | null;

  /**
   * Other links — a personal site, a portfolio
   *
   * @var {readonly string[]}
   */
  readonly links: readonly string[];
}
