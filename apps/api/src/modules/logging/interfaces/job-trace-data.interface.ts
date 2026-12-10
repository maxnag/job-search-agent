/**
 * What the data of a queued job carries for its log lines
 */
export interface IJobTraceData {
  /**
   * Request id of the chain that queued the job; a retry goes on with it
   *
   * @var {string}
   */
  readonly request_id?: string;
}
