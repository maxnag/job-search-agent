/**
 * The hours of the night the schedulers create no job — from `start` to `end`, local time of the machine; equal hours
 * mean no quiet hours
 */
export interface IQuietHours {
  /**
   * The hour the quiet starts, 0–23
   *
   * @var {number}
   */
  readonly start: number;

  /**
   * The hour the quiet ends and the first job of the day runs, 0–23
   *
   * @var {number}
   */
  readonly end: number;
}
