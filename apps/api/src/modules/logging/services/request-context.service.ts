import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { LOG_REQUEST_ID_KEY, REQUEST_ID_HEADER, isRequestId } from '@job-agent/shared';

import type { IJobTraceData } from '../interfaces/job-trace-data.interface.js';
import type { IRequestContextOptions } from '../interfaces/request-context-options.interface.js';

/**
 * The request id of a chain — an HTTP request, a schedule, a bot handler, an MCP call or a command — from where it
 * starts to the last job it queued: every line of the chain carries it
 */
@Injectable()
export class RequestContextService {
  /**
   * @param {PinoLogger} pinoLogger
   */
  constructor(private readonly pinoLogger: PinoLogger) {}

  /**
   * Request id of the chain the code runs in — the HTTP request, or a chain this service opened
   *
   * @returns {string | undefined}
   */
  currentRequestId(): string | undefined {
    const requestId: unknown = this.pinoLogger.logger.bindings()[LOG_REQUEST_ID_KEY];

    return isRequestId(requestId) ? requestId : undefined;
  }

  /**
   * Run code as a chain of its own: every line inside carries its request id and the given fields
   *
   * @param {() => T} run
   * @param {IRequestContextOptions} options
   *
   * @returns {T}
   */
  run<T>(run: () => T, options: IRequestContextOptions = {}): T {
    const { requestId = crypto.randomUUID(), bindings = {} } = options;

    return this.pinoLogger.runInContext(run, { bindings: { ...bindings, [LOG_REQUEST_ID_KEY]: requestId } });
  }

  /**
   * Data of a job queued from the current chain: the job carries its request id on
   *
   * @param {T} data
   *
   * @returns {T & IJobTraceData}
   */
  jobData<T extends object>(data: T): T & IJobTraceData {
    const requestId = this.currentRequestId();

    return requestId === undefined ? data : { ...data, request_id: requestId };
  }

  /**
   * Headers of an outgoing HTTP request of the current chain: the next service goes on with its request id
   *
   * @returns {Record<string, string>}
   */
  outgoingHeaders(): Record<string, string> {
    const requestId = this.currentRequestId();

    return requestId === undefined ? {} : { [REQUEST_ID_HEADER]: requestId };
  }
}
