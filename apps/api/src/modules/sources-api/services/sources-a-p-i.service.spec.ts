import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ATSKindEnum,
  ATSRegionEnum,
  SortOrderEnum,
  SourceCandidateDecisionEnum,
  SourceCandidateSortEnum,
  SourceCandidateStatusEnum,
  SourceFetchModeEnum,
  SourceSortEnum,
  SourceStatusEnum
} from '@job-agent/shared';

import { createQueueAddLimitMock, passQueueAddLimit } from '../../../../test/queue-add-limit.mock.js';
import type { SourceCandidateRowType } from '../../discovery/interfaces/source-candidate-row.interface.js';
import { SourceCandidateRepository } from '../../discovery/repositories/source-candidate.repository.js';
import { SourceCandidateService } from '../../discovery/services/source-candidate.service.js';
import { QueueAddLimitService } from '../../redis/services/queue-add-limit.service.js';
import { SourceRegistrationErrorCodeEnum } from '../../search/enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from '../../search/errors/source-registration.error.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { SourceRegistrationService } from '../../search/services/source-registration.service.js';
import { SourceScanOrchestrator } from '../../search/services/source-scan.orchestrator.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { SourceListRepository } from '../repositories/source-list.repository.js';
import { SourcesAPIService } from './sources-a-p-i.service.js';

const SOURCE = {
  source_id: 29,
  source_name: 'Example',
  source_url: 'https://careers.example.com/jobs',
  source_fetch_mode: SourceFetchModeEnum.HTML
} as SourceRowType;

describe('SourcesAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SourcesAPIService;
  let registration: DeepMocked<SourceRegistrationService>;
  let scans: DeepMocked<SourceScanOrchestrator>;
  let decisions: DeepMocked<SourceCandidateService>;
  let list: DeepMocked<SourceListRepository>;
  let candidates: DeepMocked<SourceCandidateRepository>;
  let events: DeepMocked<PipelineEventsService>;
  let sources: DeepMocked<SourceRepository>;
  let vacancies: DeepMocked<VacancyRepository>;
  let queueAddLimit: DeepMocked<QueueAddLimitService>;

  beforeEach(async () => {
    registration = createMock<SourceRegistrationService>();
    scans = createMock<SourceScanOrchestrator>();
    decisions = createMock<SourceCandidateService>();
    list = createMock<SourceListRepository>();
    candidates = createMock<SourceCandidateRepository>();
    events = createMock<PipelineEventsService>();
    sources = createMock<SourceRepository>();
    vacancies = createMock<VacancyRepository>();
    queueAddLimit = createQueueAddLimitMock();
    moduleFixture = await Test.createTestingModule({
      providers: [
        SourcesAPIService,
        { provide: SourceRegistrationService, useValue: registration },
        { provide: SourceScanOrchestrator, useValue: scans },
        { provide: SourceCandidateService, useValue: decisions },
        { provide: SourceListRepository, useValue: list },
        { provide: SourceCandidateRepository, useValue: candidates },
        { provide: PipelineEventsService, useValue: events },
        { provide: SourceRepository, useValue: sources },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: QueueAddLimitService, useValue: queueAddLimit }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(SourcesAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findAll', () => {
    it('passes the filter on and answers ISO dates, null kept', async () => {
      list.findAll.mockResolvedValue([
        {
          sourceId: 3,
          name: 'Acme',
          url: 'https://job-boards.greenhouse.io/acme',
          fetchMode: SourceFetchModeEnum.ATS,
          isActive: true,
          status: SourceStatusEnum.OK,
          lastScanAt: new Date('2026-11-28T06:00:00Z'),
          lastError: null,
          lastVacancyAt: null,
          vacancies: 16,
          openVacancies: 12,
          fit: 2,
          almost: 3,
          isViewed: false
        }
      ]);

      const sources = await subjectUnderTest.findAll(
        { active: true, countries: ['IL'] },
        { sort: SourceSortEnum.ID, order: SortOrderEnum.DESC }
      );

      expect(list.findAll).toHaveBeenCalledWith(
        { active: true, countries: ['IL'] },
        { sort: SourceSortEnum.ID, order: SortOrderEnum.DESC }
      );
      expect(sources).toEqual([
        {
          source_id: 3,
          name: 'Acme',
          url: 'https://job-boards.greenhouse.io/acme',
          fetch_mode: 'ats',
          is_active: true,
          status: 'ok',
          last_scan_at: '2026-11-28T06:00:00.000Z',
          last_error: null,
          last_vacancy_at: null,
          vacancies: 16,
          open_vacancies: 12,
          fit: 2,
          almost: 3,
          is_viewed: false
        }
      ]);
    });
  });

  describe('findCandidates', () => {
    it('gives each candidate the link of its board and the source it became', async () => {
      list.findCandidates.mockResolvedValue([
        {
          sourceCandidateId: 7,
          atsKind: ATSKindEnum.LEVER,
          atsRegion: ATSRegionEnum.MAIN,
          board: 'northwind',
          company: 'Northwind',
          status: SourceCandidateStatusEnum.ADDED,
          positions: 20,
          matching: 4,
          unknown: 1,
          examples: ['Senior Backend Engineer'],
          checkedAt: new Date('2026-11-27T10:00:00Z'),
          notifiedAt: null,
          sourceId: 31,
          sourceName: 'Northwind',
          isViewed: false
        },
        {
          sourceCandidateId: 8,
          atsKind: ATSKindEnum.GREENHOUSE,
          atsRegion: ATSRegionEnum.MAIN,
          board: 'contoso',
          company: 'Contoso',
          status: SourceCandidateStatusEnum.PROPOSED,
          positions: 5,
          matching: 1,
          unknown: 0,
          examples: [],
          checkedAt: new Date('2026-11-27T10:00:00Z'),
          notifiedAt: new Date('2026-11-27T10:01:00Z'),
          sourceId: null,
          sourceName: null,
          isViewed: false
        }
      ]);

      const [added, proposed] = await subjectUnderTest.findCandidates(
        { sort: SourceCandidateSortEnum.ID, order: SortOrderEnum.DESC },
        SourceCandidateStatusEnum.PROPOSED
      );

      expect(list.findCandidates).toHaveBeenCalledWith(
        { sort: SourceCandidateSortEnum.ID, order: SortOrderEnum.DESC },
        SourceCandidateStatusEnum.PROPOSED
      );
      expect(added).toEqual({
        source_candidate_id: 7,
        ats_kind: 'lever',
        board: 'northwind',
        board_url: 'https://jobs.lever.co/northwind',
        company: 'Northwind',
        status: 'added',
        positions: 20,
        matching: 4,
        unknown: 1,
        examples: ['Senior Backend Engineer'],
        checked_at: '2026-11-27T10:00:00.000Z',
        notified_at: null,
        source: { source_id: 31, name: 'Northwind' },
        is_viewed: false
      });
      expect(proposed).toMatchObject({
        board_url: 'https://job-boards.greenhouse.io/contoso',
        source: null,
        notified_at: '2026-11-27T10:01:00.000Z'
      });
    });
  });

  describe('create', () => {
    it('queues the first scan of a new source', async () => {
      registration.add.mockResolvedValue({ source: SOURCE, created: true });

      const answer = await subjectUnderTest.create({ url: SOURCE.source_url, name: 'Example' });

      expect(registration.add).toHaveBeenCalledWith({ url: SOURCE.source_url, name: 'Example' });
      expect(scans.queueScan).toHaveBeenCalledWith(29);
      expect(answer).toEqual({
        created: true,
        scan_queued: true,
        source: { source_id: 29, name: 'Example', url: SOURCE.source_url, fetch_mode: 'html' },
        board: null,
        positions: null,
        entries: null,
        passing: null,
        located: null,
        similar: [],
        looks_like_posting: false
      });
    });

    it('says the first scan is not queued while Redis is gone, the source added', async () => {
      passQueueAddLimit(queueAddLimit);
      scans.queueScan.mockImplementation(async () => new Promise<never>(() => undefined));
      registration.add.mockResolvedValue({ source: SOURCE, created: true });

      await expect(subjectUnderTest.create({ url: SOURCE.source_url })).resolves.toMatchObject({ created: true, scan_queued: false });

      expect(scans.queueScan).toHaveBeenCalledWith(29);
    });

    it('answers the entries of a new feed', async () => {
      registration.add.mockResolvedValue({
        source: { ...SOURCE, source_fetch_mode: SourceFetchModeEnum.FEED },
        created: true,
        entries: 69
      });

      await expect(subjectUnderTest.create({ url: SOURCE.source_url })).resolves.toMatchObject({
        source: { fetch_mode: 'feed' },
        entries: 69,
        positions: null
      });
    });

    it('names the similar sources and an address that looks like one vacancy', async () => {
      registration.add.mockResolvedValue({
        source: SOURCE,
        created: true,
        similar: [{ ...SOURCE, source_id: 3, source_url: 'https://jobs.lever.co/example' }],
        looksLikePosting: true
      });

      await expect(subjectUnderTest.create({ url: SOURCE.source_url })).resolves.toMatchObject({
        similar: [{ source_id: 3, name: 'Example', url: 'https://jobs.lever.co/example' }],
        looks_like_posting: true
      });
    });

    it('queues no scan for a link that already is a source, and answers what a board gave', async () => {
      registration.add.mockResolvedValue({
        source: { ...SOURCE, source_fetch_mode: SourceFetchModeEnum.ATS },
        created: false,
        board: { kind: ATSKindEnum.LEVER, board: 'northwind', region: ATSRegionEnum.MAIN },
        positions: 20,
        passing: 4,
        located: 18
      });

      const answer = await subjectUnderTest.create({ url: SOURCE.source_url });

      expect(scans.queueScan).not.toHaveBeenCalled();
      expect(answer).toMatchObject({ created: false, scan_queued: false, positions: 20, passing: 4, located: 18 });
    });

    it('answers SOURCE_URL_INVALID for a link the registration refuses', async () => {
      registration.add.mockRejectedValue(new SourceRegistrationError(SourceRegistrationErrorCodeEnum.SOURCE_URL_INVALID, 'mailto:x'));

      await expect(subjectUnderTest.create({ url: 'mailto:x' })).rejects.toThrow(BadRequestException);
    });

    it.each([
      ['a board', SourceRegistrationErrorCodeEnum.SOURCE_BOARD_UNREADABLE],
      ['a page', SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE]
    ])('answers the code of %s not read, and adds nothing', async (_case, code) => {
      registration.add.mockRejectedValue(new SourceRegistrationError(code, 'timeout'));

      await expect(subjectUnderTest.create({ url: 'https://jobs.lever.co/nobody' })).rejects.toMatchObject({
        response: { code }
      });
      await expect(subjectUnderTest.create({ url: 'https://jobs.lever.co/nobody' })).rejects.toThrow(UnprocessableEntityException);
      expect(scans.queueScan).not.toHaveBeenCalled();
    });

    it('passes on any other failure', async () => {
      registration.add.mockRejectedValue(new Error('database down'));

      await expect(subjectUnderTest.create({ url: SOURCE.source_url })).rejects.toThrow('database down');
    });
  });

  describe('update', () => {
    it('answers while Redis is gone, the waiting vacancies handed over', async () => {
      passQueueAddLimit(queueAddLimit);
      events.queueExtraction.mockImplementation(async () => new Promise<never>(() => undefined));
      sources.setActive.mockResolvedValue({ ...SOURCE, source_fetch_mode: SourceFetchModeEnum.JOB_MAIL, source_is_active: true });
      vacancies.findListedIds.mockResolvedValue([7, 8]);

      await expect(subjectUnderTest.update(29, { isActive: true })).resolves.toEqual({ source_id: 29, is_active: true });

      expect(events.queueExtraction).toHaveBeenCalledWith([7, 8]);
    });

    it('switches a source off and queues nothing', async () => {
      sources.setActive.mockResolvedValue({ ...SOURCE, source_is_active: false });

      await expect(subjectUnderTest.update(29, { isActive: false })).resolves.toEqual({ source_id: 29, is_active: false });
      expect(sources.setActive).toHaveBeenCalledWith(29, false);
      expect(events.queueExtraction).not.toHaveBeenCalled();
    });

    it('leaves the vacancies of a career page switched on to its scan', async () => {
      sources.setActive.mockResolvedValue({ ...SOURCE, source_is_active: true });

      await subjectUnderTest.update(29, { isActive: true });

      expect(events.queueExtraction).not.toHaveBeenCalled();
    });

    it.each([
      ['a sender of job alerts', SourceFetchModeEnum.JOB_MAIL],
      ['the source of the vacancies added by hand', SourceFetchModeEnum.MANUAL]
    ])('queues the waiting vacancies of %s switched on', async (_case, mode) => {
      sources.setActive.mockResolvedValue({ ...SOURCE, source_is_active: true, source_fetch_mode: mode });
      vacancies.findListedIds.mockResolvedValue([7, 8]);

      await subjectUnderTest.update(29, { isActive: true });

      expect(events.queueExtraction).toHaveBeenCalledWith([7, 8]);
    });

    it('answers SOURCE_NOT_FOUND for a source that does not exist', async () => {
      sources.setActive.mockResolvedValue(undefined);

      await expect(subjectUnderTest.update(99, { isActive: true })).rejects.toMatchObject({ response: { code: 'SOURCE_NOT_FOUND' } });
    });
  });

  describe('decide', () => {
    it('applies the decision as a card button does and names the source an added board became', async () => {
      decisions.decide.mockResolvedValue(SourceCandidateStatusEnum.ADDED);
      candidates.findOne.mockResolvedValue({ source_id: 31 } as SourceCandidateRowType);

      await expect(subjectUnderTest.decide(7, SourceCandidateDecisionEnum.ADD)).resolves.toEqual({
        status: SourceCandidateStatusEnum.ADDED,
        source_id: 31
      });
      expect(decisions.decide).toHaveBeenCalledWith(7, SourceCandidateDecisionEnum.ADD);
    });

    it('answers no source for an ignored board', async () => {
      decisions.decide.mockResolvedValue(SourceCandidateStatusEnum.IGNORED);
      candidates.findOne.mockResolvedValue({ source_id: null } as SourceCandidateRowType);

      await expect(subjectUnderTest.decide(7, SourceCandidateDecisionEnum.IGNORE)).resolves.toEqual({
        status: SourceCandidateStatusEnum.IGNORED,
        source_id: null
      });
    });

    it('answers SOURCE_CANDIDATE_NOT_FOUND for a candidate that does not exist', async () => {
      decisions.decide.mockResolvedValue(undefined);

      await expect(subjectUnderTest.decide(99, SourceCandidateDecisionEnum.ADD)).rejects.toThrow(NotFoundException);
      expect(candidates.findOne).not.toHaveBeenCalled();
    });
  });
});
