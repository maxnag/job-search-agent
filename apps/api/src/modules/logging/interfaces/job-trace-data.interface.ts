/**
 * What the data of every queue job carries besides its own fields: the request id of the chain that queued it
 */
export interface IJobTraceData {
  /**
   * Request id of the chain that queued the job — none for a job a schedule queued
   *
   * @var {string}
   */
  readonly request_id?: string;
}
