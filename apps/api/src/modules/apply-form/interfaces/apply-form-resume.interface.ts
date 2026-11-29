/**
 * The current resume version of a profile, as a form is filled in from it
 */
export interface IApplyFormResume {
  /**
   * Resume version id
   *
   * @var {number}
   */
  readonly resumeId: number;

  /**
   * Name of the uploaded file
   *
   * @var {string}
   */
  readonly fileName: string;

  /**
   * Path of the stored file within `STORAGE_DIR`; null — the version was stored without its file
   *
   * @var {string | null}
   */
  readonly filePath: string | null;

  /**
   * The extraction of the version, with its contacts
   *
   * @var {Record<string, unknown>}
   */
  readonly data: Record<string, unknown>;
}
