import type { DeepMocked } from '@golevelup/ts-vitest';
import type { PinoLogger } from 'nestjs-pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { createPinoLoggerMock } from '../../../../test/pino-logger.mock.js';
import { RequestContextService } from './request-context.service.js';

const REQUEST_ID = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

describe('RequestContextService (unit)', () => {
  let pinoLogger: DeepMocked<PinoLogger>;
  let subjectUnderTest: RequestContextService;

  const bindingsOfContext = (bindings: Record<string, unknown>): void => {
    Object.defineProperty(pinoLogger, 'logger', { value: { bindings: () => bindings }, configurable: true });
  };

  beforeEach(() => {
    pinoLogger = createPinoLoggerMock();
    subjectUnderTest = new RequestContextService(pinoLogger);
  });

  describe('currentRequestId', () => {
    it('reads the request id of the chain the code runs in', () => {
      bindingsOfContext({ request_id: REQUEST_ID, context: 'SomeService' });

      expect(subjectUnderTest.currentRequestId()).toBe(REQUEST_ID);
    });

    it('has none outside any chain', () => {
      bindingsOfContext({});

      expect(subjectUnderTest.currentRequestId()).toBeUndefined();
    });

    it('has none when the context holds something other than text', () => {
      bindingsOfContext({ request_id: 42 });

      expect(subjectUnderTest.currentRequestId()).toBeUndefined();
    });
  });

  describe('run', () => {
    it('opens a context under the given request id with the given fields', () => {
      expect(subjectUnderTest.run(() => 'done', { requestId: REQUEST_ID, bindings: { queue: 'extract' } })).toBe('done');
      expect(pinoLogger.runInContext).toHaveBeenCalledWith(expect.any(Function), {
        bindings: { queue: 'extract', request_id: REQUEST_ID }
      });
    });

    it('starts a chain of its own when no request id is given', () => {
      subjectUnderTest.run(() => 'done');

      expect(pinoLogger.runInContext).toHaveBeenCalledWith(expect.any(Function), {
        bindings: { request_id: expect.stringMatching(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/) as string }
      });
    });

    it('gives each chain a request id of its own', () => {
      subjectUnderTest.run(() => 'first');
      subjectUnderTest.run(() => 'second');

      const [first, second] = pinoLogger.runInContext.mock.calls.map(
        ([, options]) => (options?.bindings as Record<string, unknown>).request_id
      );

      expect(first).not.toBe(second);
    });

    it('keeps the request id when a field of the same name is given', () => {
      subjectUnderTest.run(() => 'done', { requestId: REQUEST_ID, bindings: { request_id: 'other' } });

      expect(pinoLogger.runInContext).toHaveBeenCalledWith(expect.any(Function), { bindings: { request_id: REQUEST_ID } });
    });
  });

  describe('jobData', () => {
    it('carries the request id of the chain on to the job', () => {
      bindingsOfContext({ request_id: REQUEST_ID });

      expect(subjectUnderTest.jobData({ vacancy_id: 7 })).toEqual({ vacancy_id: 7, request_id: REQUEST_ID });
    });

    it('leaves the data as it is outside any chain', () => {
      bindingsOfContext({});

      expect(subjectUnderTest.jobData({ vacancy_id: 7 })).toEqual({ vacancy_id: 7 });
    });
  });
});
