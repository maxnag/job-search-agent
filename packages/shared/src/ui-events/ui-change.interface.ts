import type { UIChangeTopicEnum } from './ui-change-topic.enum.js';

/**
 * A signal that data changed: who it is for and what changed — never the data itself
 */
export interface IUIChange {
  /**
   * Whose data changed: `UI_CHANGE_OWNER_SCOPE` while the application has one user
   *
   * @var {string}
   */
  readonly scope: string;

  /**
   * What changed
   *
   * @var {UIChangeTopicEnum}
   */
  readonly topic: UIChangeTopicEnum;
}
