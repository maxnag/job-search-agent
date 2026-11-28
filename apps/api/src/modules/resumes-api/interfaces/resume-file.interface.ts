/**
 * The stored file of a resume version
 */
export interface IResumeFile {
  /**
   * Name of the uploaded file
   *
   * @var {string}
   */
  readonly fileName: string;

  /**
   * Absolute path of the file on the disk
   *
   * @var {string}
   */
  readonly path: string;

  /**
   * Size in bytes
   *
   * @var {number}
   */
  readonly size: number;
}
