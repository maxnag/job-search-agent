import type { JobMailKindEnum, JobMailMessageStatusEnum } from '@job-agent/shared';

/**
 * What is known of an e-mail read before
 */
export interface IJobMailKnown {
  /**
   * Kind it was given
   *
   * @var {JobMailKindEnum}
   */
  readonly kind: JobMailKindEnum;

  /**
   * How its reading ended
   *
   * @var {JobMailMessageStatusEnum}
   */
  readonly status: JobMailMessageStatusEnum;
}
