/**
 * The part of a file multer keeps in memory that the upload reads
 */
export interface IUploadedFile {
  /**
   * File name on the owner's machine
   *
   * @var {string}
   */
  readonly originalname: string;

  /**
   * Media type the browser declared
   *
   * @var {string}
   */
  readonly mimetype: string;

  /**
   * Size in bytes
   *
   * @var {number}
   */
  readonly size: number;

  /**
   * Content
   *
   * @var {Buffer}
   */
  readonly buffer: Buffer;
}
