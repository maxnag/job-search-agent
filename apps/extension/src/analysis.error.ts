/**
 * A pasted text was not analysed; the code picks the message the panel shows
 */
export class AnalysisError extends Error {
  /**
   * @param {string} code
   * @param {string} [requestId] What the failure is found in the logs by
   * @param {unknown} [cause]
   */
  constructor(
    readonly code: string,
    readonly requestId?: string,
    cause?: unknown
  ) {
    super(code, { cause });
    this.name = 'AnalysisError';
  }
}
