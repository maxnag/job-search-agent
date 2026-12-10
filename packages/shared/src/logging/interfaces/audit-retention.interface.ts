/**
 * How long the audit table keeps its rows
 */
export interface IAuditRetention {
  /**
   * Days a row is kept when its event has no days of its own: 365
   *
   * @var {number}
   */
  readonly defaultDays: number;

  /**
   * Days `client_ip` is kept before it is set to null: 90
   *
   * @var {number}
   */
  readonly clientIPDays: number;

  /**
   * Days of the events the law or the project keeps longer — purchases, consents — with the ground written next to the
   * value in the project
   *
   * @var {Readonly<Record<string, number>>}
   */
  readonly eventDays: Readonly<Record<string, number>>;
}
