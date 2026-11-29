/**
 * A file a form sent
 */
export interface IReceivedFile {
  /**
   * File name as the browser sent it
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Media type as the browser sent it
   *
   * @var {string | undefined}
   */
  readonly type?: string;

  /**
   * The bytes that arrived
   *
   * @var {Buffer}
   */
  readonly bytes: Buffer;
}

/**
 * A form as it arrived at the receiver of the harness
 */
export interface IReceivedForm {
  /**
   * Text fields by name
   *
   * @var {Readonly<Record<string, string>>}
   */
  readonly fields: Readonly<Record<string, string>>;

  /**
   * Files by the name of their field
   *
   * @var {Readonly<Record<string, IReceivedFile>>}
   */
  readonly files: Readonly<Record<string, IReceivedFile>>;
}
