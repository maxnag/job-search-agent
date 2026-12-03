/**
 * What switching a source did
 */
export interface ISourceUpdateAnswer {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly source_id: number;

  /**
   * The owner's switch now
   *
   * @var {boolean}
   */
  readonly is_active: boolean;
}
