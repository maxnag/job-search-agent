import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { type Job, UnrecoverableError, type Worker } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobNameEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { RedisService } from '../../redis/services/redis.service.js';
import type { IExtractVacancyJob } from '../../vacancies/interfaces/extract-vacancy-job.interface.js';
import { VacancyExtractionOutcomeEnum } from '../enums/vacancy-extraction-outcome.enum.js';
import { VacancyExtractionOrchestrator } from '../services/vacancy-extraction.orchestrator.js';
import { ExtractConsumer } from './extract.consumer.js';

/**
 * An extract job
 *
 * @param {JobNameEnum} name
 * @param {IExtractVacancyJob} data
 *
 * @returns {Job<IExtractVacancyJob, unknown, JobNameEnum>}
 */
function job(
  name: JobNameEnum = JobNameEnum.EXTRACT_VACANCY,
  data: IExtractVacancyJob = { vacancy_id: 7 }
): Job<IExtractVacancyJob, unknown, JobNameEnum> {
  return { id: '1', name, data, attemptsMade: 3, opts: { attempts: 3 }, updateData: async () => Promise.resolve() } as unknown as Job<
    IExtractVacancyJob,
    unknown,
    JobNameEnum
  >;
}

describe('ExtractConsumer (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ExtractConsumer;
  let orchestrator: DeepMocked<VacancyExtractionOrchestrator>;

  const env: Record<string, unknown> = { EXTRACT_CONCURRENCY: 2, NODE_ENV: 'development' };

  beforeEach(async () => {
    env.NODE_ENV = 'development';
    orchestrator = createMock<VacancyExtractionOrchestrator>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        { provide: RequestContextService, useValue: createRequestContextMock() },
        ExtractConsumer,
        { provide: VacancyExtractionOrchestrator, useValue: orchestrator },
        { provide: ConfigService, useValue: createConfigMock(env) },
        { provide: RedisService, useValue: createMock<RedisService>() }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ExtractConsumer);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('sets the concurrency of its worker from the configuration at start', () => {
    const worker = { concurrency: 1 } as Worker;

    Object.assign(subjectUnderTest, { _worker: worker });
    subjectUnderTest.onApplicationBootstrap();

    expect(worker.concurrency).toBe(2);
  });

  describe('process', () => {
    it('extracts the vacancy of the job', async () => {
      orchestrator.extract.mockResolvedValue({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.EXTRACTED });

      await expect(subjectUnderTest.process(job())).resolves.toEqual({ vacancy_id: 7, outcome: 'extracted' });
      expect(orchestrator.extract).toHaveBeenCalledWith(7, { sourceId: undefined, force: undefined });
    });

    it('passes on the source that asked and whether it is forced', async () => {
      orchestrator.extract.mockResolvedValue({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.EXTRACTED });

      await subjectUnderTest.process(job(JobNameEnum.EXTRACT_VACANCY, { vacancy_id: 7, source_id: 3, force: true }));

      expect(orchestrator.extract).toHaveBeenCalledWith(7, { sourceId: 3, force: true });
    });

    it('refuses an unknown job for good', async () => {
      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE))).rejects.toThrow(UnrecoverableError);
      expect(orchestrator.extract).not.toHaveBeenCalled();
    });

    it('retries a transient failure', async () => {
      const failure = new CrawlError(CrawlErrorCodeEnum.FETCH_FAILED, 'timeout');

      orchestrator.extract.mockRejectedValue(failure);

      await expect(subjectUnderTest.process(job())).rejects.toBe(failure);
    });

    it('stops the retries of a permanent failure', async () => {
      orchestrator.extract.mockRejectedValue(new Error('VACANCY_NOT_FOUND: 7'));

      await expect(subjectUnderTest.process(job())).rejects.toThrow(UnrecoverableError);
    });
  });

  it('onFailed logs an error after the last attempt', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    subjectUnderTest.onFailed(job(), new Error('timeout'));

    expect(error).toHaveBeenCalledWith('Job extract-vacancy 1 failed: timeout', expect.any(String));
  });

  it('onCompleted logs the job at debug level, its fields come from the context of the job', () => {
    const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

    subjectUnderTest.onCompleted(job());

    expect(debug).toHaveBeenCalledWith('Extract job completed');
  });
  describe('the error a failed job keeps', () => {
    it('is one line — name and message — for an error with a code in production', async () => {
      env.NODE_ENV = 'production';
      orchestrator.extract.mockRejectedValue(new Error('VACANCY_NOT_FOUND: 7'));

      await expect(subjectUnderTest.process(job())).rejects.toMatchObject({
        stack: 'UnrecoverableError: VACANCY_NOT_FOUND: 7'
      });
    });

    it('keeps the whole stack of an error with a code in development', async () => {
      orchestrator.extract.mockRejectedValue(new Error('VACANCY_NOT_FOUND: 7'));

      const error = (await subjectUnderTest.process(job()).catch((thrown: unknown) => thrown)) as Error;

      expect(error.stack?.split('\n').length).toBeGreaterThan(1);
    });

    it('keeps the whole stack of an error of the runtime in production', async () => {
      env.NODE_ENV = 'production';
      orchestrator.extract.mockRejectedValue(new TypeError("Cannot read properties of undefined (reading 'id')"));

      const error = (await subjectUnderTest.process(job()).catch((thrown: unknown) => thrown)) as Error;

      expect(error.stack?.split('\n').length).toBeGreaterThan(1);
    });
  });
});
