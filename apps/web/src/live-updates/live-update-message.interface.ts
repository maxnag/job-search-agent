import type { UIChangeTopicEnum } from '@job-agent/shared';

/**
 * What the tab with the stream tells the other tabs: a topic changed, anything may have changed — the stream came
 * back after a loss — or the stream is lost
 */
export interface ILiveUpdateMessage {
  /**
   * The topic that changed; none when anything may have changed
   *
   * @var {UIChangeTopicEnum | undefined}
   */
  readonly topic?: UIChangeTopicEnum;

  /**
   * The stream is lost — the API does not answer; nothing changed
   *
   * @var {true | undefined}
   */
  readonly streamLost?: true;
}
