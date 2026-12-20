/**
 * Free and taken part of a resource
 */
export interface IResourceUsage {
  /**
   * What can still be taken, in bytes
   *
   * @var {number}
   */
  readonly available: number;

  /**
   * What is taken, in bytes
   *
   * @var {number}
   */
  readonly used: number;
}
