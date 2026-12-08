import { type DeepMocked, createMock } from '@golevelup/ts-vitest';

import { RequestContextService } from '../src/modules/logging/services/request-context.service.js';

/**
 * A `RequestContextService` outside any chain: a context runs the code it is given at once, and the data of a job
 * stays as it is given
 *
 * @returns {DeepMocked<RequestContextService>}
 */
export function createRequestContextMock(): DeepMocked<RequestContextService> {
  const requestContext = createMock<RequestContextService>();

  requestContext.run.mockImplementation(run => run());
  requestContext.jobData.mockImplementation(data => data);
  requestContext.currentRequestId.mockReturnValue(undefined);

  return requestContext;
}
