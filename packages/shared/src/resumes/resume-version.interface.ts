/**
 * One uploaded version of the resume of a profile, as the web UI lists it — never its text
 */
export interface IResumeVersion {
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
   * When it was uploaded, ISO 8601
   *
   * @var {string}
   */
  readonly uploadedAt: string;

  /**
   * The version the profile is matched by now
   *
   * @var {boolean}
   */
  readonly isCurrent: boolean;

  /**
   * Years of experience counted from the jobs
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
}
