import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { type Job, UnrecoverableError } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, JobNameEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import { createWorkerMock } from '../../../../test/worker.mock.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { CandidateCheckOrchestrator } from '../../discovery/services/candidate-check.orchestrator.js';
import { DiscoveryOrchestrator } from '../../discovery/services/discovery.orchestrator.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';
import type { IScanSourceJob } from '../interfaces/scan-source-job.interface.js';
import { SourceScanOrchestrator } from '../services/source-scan.orchestrator.js';
import { SearchConsumer } from './search.consumer.js';

const SUMMARY = {
  sourceId: 1,
  outcome: SourceScanOutcomeEnum.SCANNED,
  pages: 1,
  links: 3,
  positions: 2,
  reused: 0,
  ignored: 0,
  created: 2,
  skipped: 1,
  closed: 0,
  queued: 1,
  unread: 0,
  gaps: []
};

/**
 * A search job
 *
 * @param {JobNameEnum} name
 * @param {IScanSourceJob} [data]
 *
 * @returns {Job<IScanSourceJob, unknown, JobNameEnum>}
 */
function job(name: JobNameEnum, data: IScanSourceJob = { source_id: 1 }): Job<IScanSourceJob, unknown, JobNameEnum> {
  return createMock<Job<IScanSourceJob, unknown, JobNameEnum>>({
    id: '1',
    name,
    data,
    attemptsMade: 1,
    opts: { attempts: 3 }
  });
}

describe('SearchConsumer (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SearchConsumer;
  let orchestrator: DeepMocked<SourceScanOrchestrator>;
  let discovery: DeepMocked<DiscoveryOrchestrator>;
  let candidateCheck: DeepMocked<CandidateCheckOrchestrator>;

  const env: Record<string, unknown> = { NODE_ENV: 'development' };

  beforeEach(async () => {
    env.NODE_ENV = 'development';
    orchestrator = createMock<SourceScanOrchestrator>();
    discovery = createMock<DiscoveryOrchestrator>();
    candidateCheck = createMock<CandidateCheckOrchestrator>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        { provide: RequestContextService, useValue: createRequestContextMock() },
        SearchConsumer,
        { provide: SourceScanOrchestrator, useValue: orchestrator },
        { provide: DiscoveryOrchestrator, useValue: discovery },
        { provide: CandidateCheckOrchestrator, useValue: candidateCheck },
        { provide: ConfigService, useValue: createConfigMock(env) },
        { provide: RedisService, useValue: createMock<RedisService>() }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(SearchConsumer);
    Object.assign(subjectUnderTest, { _worker: createWorkerMock() });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('process', () => {
    it('queues the scans of the schedule', async () => {
      orchestrator.queueScans.mockResolvedValue(2);

      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCES))).resolves.toBe(2);
    });

    it('scans the source of the job and answers the summary under the names of the queue', async () => {
      orchestrator.scan.mockResolvedValue(SUMMARY);

      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE, { source_id: 1, force: true }))).resolves.toEqual({
        source_id: 1,
        outcome: 'scanned',
        pages: 1,
        links: 3,
        positions: 2,
        reused: 0,
        ignored: 0,
        created: 2,
        skipped: 1,
        closed: 0,
        queued: 1,
        unread: 0,
        gaps: []
      });
      expect(orchestrator.scan).toHaveBeenCalledWith({ sourceId: 1, force: true });
    });

    it('runs the scheduled discovery for real, not as a dry run', async () => {
      const board = {
        kind: ATSKindEnum.LEVER,
        board: 'northwind',
        company: 'Northwind',
        positions: 20,
        matching: 4,
        unknown: 1,
        status: SourceCandidateStatusEnum.PROPOSED
      };

      discovery.discover.mockResolvedValue({
        queries: 3,
        boards: 2,
        known: 1,
        failed: 0,
        cards: 1,
        discovered: [{ ...board, candidateId: 9 }]
      });

      await expect(subjectUnderTest.process(job(JobNameEnum.DISCOVER_SOURCES))).resolves.toEqual({
        queries: 3,
        boards: 2,
        known: 1,
        failed: 0,
        cards: 1,
        discovered: [{ ...board, candidate_id: 9 }]
      });
      expect(discovery.discover).toHaveBeenCalledWith(false);
    });

    it('runs the scheduled check of the known boards for real, not as a dry run', async () => {
      const summary = { boards: 5, read: 4, asked: 2, failed: 1, skipped: 0, cards: 0, proposed: [] };

      candidateCheck.check.mockResolvedValue(summary);

      await expect(subjectUnderTest.process(job(JobNameEnum.CHECK_CANDIDATES))).resolves.toEqual(summary);
      expect(candidateCheck.check).toHaveBeenCalledWith(false);
    });

    it('stops the discovery for good when the web search refuses the key', async () => {
      discovery.discover.mockRejectedValue(new Error('BRAVE_SEARCH_UNAUTHORIZED: HTTP 401'));

      await expect(subjectUnderTest.process(job(JobNameEnum.DISCOVER_SOURCES))).rejects.toThrow(UnrecoverableError);
    });

    it('refuses an unknown job for good', async () => {
      await expect(subjectUnderTest.process(job(JobNameEnum.EXTRACT_VACANCY))).rejects.toThrow('JOB_NAME_UNKNOWN: extract-vacancy');
    });

    it('retries a transient failure and stops on a permanent one', async () => {
      const transient = new CrawlError(CrawlErrorCodeEnum.FETCH_FAILED, 'timeout');

      orchestrator.scan.mockRejectedValueOnce(transient);
      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE))).rejects.toBe(transient);

      orchestrator.scan.mockRejectedValueOnce(new Error('SOURCE_NOT_FOUND: 1'));
      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE))).rejects.toThrow(UnrecoverableError);
    });
  });

  it('onFailed warns about a retry', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    subjectUnderTest.onFailed(job(JobNameEnum.SCAN_SOURCE), new Error('timeout'));

    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ message: 'Job will be retried: timeout' }));
  });

  describe('the error a failed job keeps', () => {
    it('is one line — name and message — for an error with a code in production', async () => {
      env.NODE_ENV = 'production';
      orchestrator.scan.mockRejectedValue(new Error('SOURCE_NOT_FOUND: 1'));

      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE))).rejects.toMatchObject({
        stack: 'UnrecoverableError: SOURCE_NOT_FOUND: 1'
      });
    });

    it('keeps the whole stack of an error with a code in development', async () => {
      orchestrator.scan.mockRejectedValue(new Error('SOURCE_NOT_FOUND: 1'));

      const error = (await subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE)).catch((thrown: unknown) => thrown)) as Error;

      expect(error.stack?.split('\n').length).toBeGreaterThan(1);
    });

    it('keeps the whole stack of an error of the runtime in production', async () => {
      env.NODE_ENV = 'production';
      orchestrator.scan.mockRejectedValue(new TypeError("Cannot read properties of undefined (reading 'id')"));

      const error = (await subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE)).catch((thrown: unknown) => thrown)) as Error;

      expect(error.stack?.split('\n').length).toBeGreaterThan(1);
    });
  });
});
