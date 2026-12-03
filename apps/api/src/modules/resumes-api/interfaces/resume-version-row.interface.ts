/**
 * A resume version as the repository reads it
 */
export interface IResumeVersionRow {
  /**
   * Resume version id
   *
   * @var {number}
   */
  readonly resumeId: number;

  /**
   * Profile
   *
   * @var {string}
   */
  readonly profile: string;

  /**
   * Name of the uploaded file
   *
   * @var {string}
   */
  readonly fileName: string;

  /**
   * When it was uploaded
   *
   * @var {Date}
   */
  readonly uploadedAt: Date;

  /**
   * The current version of its profile
   *
   * @var {boolean}
   */
  readonly isCurrent: boolean;

  /**
   * Years of experience
   *
   * @var {number | null}
   */
  readonly experienceYears: number | null;

  /**
   * LLM that read it
   *
   * @var {string}
   */
  readonly model: string;

  /**
   * The version keeps the contacts of the person; false — read before contacts were kept, upload the file again
   *
   * @var {boolean}
   */
  readonly hasContacts: boolean;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;
}
