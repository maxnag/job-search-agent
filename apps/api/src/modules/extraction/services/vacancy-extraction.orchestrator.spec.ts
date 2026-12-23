import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import {
  ATSKindEnum,
  HebrewRequirementEnum,
  SourceFetchModeEnum,
  SourceStatusEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import type { IATSClient } from '../../ats/interfaces/a-t-s-client.interface.js';
import { ATSClientRegistry } from '../../ats/services/a-t-s-client.registry.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { VacancyMatchingService } from '../../matching/services/vacancy-matching.service.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { VacancyExtractionOutcomeEnum } from '../enums/vacancy-extraction-outcome.enum.js';
import { textHash } from '../helpers/vacancy-text.helper.js';
import type { VacancyExtractionType } from '../schemas/vacancy-extraction.schema.js';
import { VacancyExtractionOrchestrator } from './vacancy-extraction.orchestrator.js';
import { VacancyExtractionService } from './vacancy-extraction.service.js';

const PAGE_TEXT = 'Backend Developer\nTypeScript required';

const VACANCY = {
  vacancy_id: 7,
  source_id: 1,
  vacancy_url: 'https://careers.example.com/jobs/7',
  vacancy_stage: VacancyStageEnum.LISTED,
  vacancy_data: null,
  vacancy_text_hash: null,
  vacancy_extract_failures: 0
} as VacancyRowType;

/**
 * An LLM answer that failed the schema on an empty title, as the LLM clients throw it
 *
 * @returns {Error}
 */
function schemaFailure(): Error {
  const result = z.object({ title: z.string().min(1) }).safeParse({ title: '' });

  return new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema', { cause: result.error });
}

const EXTRACTION: VacancyExtractionType = {
  is_open: true,
  title: 'Backend Developer',
  company: 'Northwind',
  level: null,
  country: 'IL',
  city: 'Haifa',
  work_mode: WorkModeEnum.HYBRID,
  programming_languages: [{ name: 'TypeScript', required: true }],
  frameworks: [],
  years_required: null,
  hebrew: HebrewRequirementEnum.NONE,
  summary: 'Builds the API.'
};

describe('VacancyExtractionOrchestrator (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: VacancyExtractionOrchestrator;
  let crawler: DeepMocked<CrawlerService>;
  let extraction: DeepMocked<VacancyExtractionService>;
  let matching: DeepMocked<VacancyMatchingService>;
  let events: DeepMocked<PipelineEventsService>;
  let vacancies: DeepMocked<VacancyRepository>;
  let sources: DeepMocked<SourceRepository>;
  let registry: DeepMocked<ATSClientRegistry>;
  let atsClient: DeepMocked<IATSClient>;

  beforeEach(async () => {
    crawler = createMock<CrawlerService>();
    extraction = createMock<VacancyExtractionService>();
    matching = createMock<VacancyMatchingService>();
    events = createMock<PipelineEventsService>();
    vacancies = createMock<VacancyRepository>();
    sources = createMock<SourceRepository>();
    registry = createMock<ATSClientRegistry>();
    atsClient = createMock<IATSClient>();
    registry.findOne.mockReturnValue(atsClient);
    vacancies.findOne.mockResolvedValue(VACANCY);
    sources.findOne.mockResolvedValue({ source_is_active: true, source_fetch_mode: SourceFetchModeEnum.RENDERED } as SourceRowType);
    crawler.fetchPage.mockResolvedValue({
      url: VACANCY.vacancy_url,
      status: 200,
      headers: {},
      html: '<main><p>Backend Developer</p><p>TypeScript required</p></main>'
    });
    extraction.extract.mockResolvedValue({ data: EXTRACTION, model: 'claude-haiku-5-5' });
    matching.matchVacancy.mockResolvedValue({ verdicts: { fit: 1, almost: 0, no_fit: 0 }, notifiableMatchIds: [31], unreadable: 0 });
    moduleFixture = await Test.createTestingModule({
      providers: [
        VacancyExtractionOrchestrator,
        { provide: CrawlerService, useValue: crawler },
        { provide: ATSClientRegistry, useValue: registry },
        { provide: VacancyExtractionService, useValue: extraction },
        { provide: VacancyMatchingService, useValue: matching },
        { provide: PipelineEventsService, useValue: events },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: SourceRepository, useValue: sources },
        {
          provide: ConfigService,
          useValue: createConfigMock({
            VACANCY_TEXT_MAX_CHARS: 12_000,
            VACANCY_MIN_TEXT_CHARS: 30,
            VACANCY_EXTRACT_MAX_FAILURES: 3
          })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(VacancyExtractionOrchestrator);
  });

  afterEach(async () => {
    await moduleFixture.close();
    vi.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('fetches the page in the mode of its source, extracts, stores, matches and announces the matches', async () => {
    await expect(subjectUnderTest.extract(7)).resolves.toEqual({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.EXTRACTED });

    expect(crawler.fetchPage).toHaveBeenCalledWith(VACANCY.vacancy_url, SourceFetchModeEnum.RENDERED);
    expect(extraction.extract).toHaveBeenCalledWith(PAGE_TEXT);

    const [vacancyId, values] = vacancies.update.mock.calls[0] ?? [];

    expect(vacancyId).toBe(7);
    expect(values).toMatchObject({
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      vacancy_skip_reason: null,
      vacancy_text_hash: textHash(PAGE_TEXT),
      vacancy_country: 'IL',
      vacancy_city: 'Haifa',
      vacancy_work_mode: WorkModeEnum.HYBRID,
      vacancy_checked_at: expect.any(Date) as Date
    });
    expect(values?.vacancy_data).toEqual({
      title: 'Backend Developer',
      company: 'Northwind',
      level: null,
      country: 'IL',
      city: 'Haifa',
      work_mode: 'hybrid',
      required_languages: [{ key: 'typescript', name: 'TypeScript', is_unknown: false }],
      preferred_languages: [],
      frameworks: [],
      years_required: null,
      hebrew: 'none',
      summary: 'Builds the API.',
      model: 'claude-haiku-5-5'
    });
    expect(matching.matchVacancy).toHaveBeenCalledWith(
      expect.objectContaining({ vacancy_id: 7, vacancy_stage: VacancyStageEnum.EXTRACTED })
    );
    expect(events.vacanciesMatched).toHaveBeenCalledWith([31]);
    expect(events.vacancyChanged).not.toHaveBeenCalled();
  });

  it('fetches in the html mode when the source is gone', async () => {
    sources.findOne.mockResolvedValue(undefined);

    await subjectUnderTest.extract(7);

    expect(crawler.fetchPage).toHaveBeenCalledWith(VACANCY.vacancy_url, SourceFetchModeEnum.HTML);
  });

  describe('a switched-off source', () => {
    const OFF = { source_fetch_mode: SourceFetchModeEnum.HTML, source_is_active: false } as SourceRowType;
    const ON = { source_fetch_mode: SourceFetchModeEnum.HTML, source_is_active: true } as SourceRowType;

    it('leaves its vacancy as it is — no request, no LLM', async () => {
      sources.findOne.mockResolvedValue(OFF);

      await expect(subjectUnderTest.extract(7)).resolves.toEqual({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.SKIPPED });
      expect(sources.findOne).toHaveBeenCalledWith(1);
      expect(crawler.fetchPage).not.toHaveBeenCalled();
      expect(extraction.extract).not.toHaveBeenCalled();
      expect(vacancies.update).not.toHaveBeenCalled();
    });

    it('is asked again before the LLM', async () => {
      sources.findOne.mockResolvedValueOnce(ON).mockResolvedValueOnce(ON).mockResolvedValue(OFF);

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.SKIPPED });
      expect(crawler.fetchPage).toHaveBeenCalled();
      expect(extraction.extract).not.toHaveBeenCalled();
      expect(vacancies.update).not.toHaveBeenCalled();
    });

    it('is extracted when forced', async () => {
      sources.findOne.mockResolvedValue(OFF);

      await expect(subjectUnderTest.extract(7, { force: true })).resolves.toMatchObject({
        outcome: VacancyExtractionOutcomeEnum.EXTRACTED
      });
    });

    it('does not hold a vacancy another, switched-on source listed', async () => {
      sources.findOne.mockImplementation(sourceId => Promise.resolve(sourceId === 2 ? ON : OFF));

      await expect(subjectUnderTest.extract(7, { sourceId: 2 })).resolves.toMatchObject({
        outcome: VacancyExtractionOutcomeEnum.EXTRACTED
      });
    });
  });

  it('refuses an unknown vacancy', async () => {
    vacancies.findOne.mockResolvedValue(undefined);

    await expect(subjectUnderTest.extract(9)).rejects.toThrow('VACANCY_NOT_FOUND: 9');
  });

  it.each([VacancyStageEnum.SKIPPED, VacancyStageEnum.CLOSED])('does not extract a %s vacancy', async stage => {
    vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_stage: stage });

    await expect(subjectUnderTest.extract(7)).resolves.toEqual({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.SKIPPED });
    expect(crawler.fetchPage).not.toHaveBeenCalled();
  });

  it('only marks a known page as checked when its text did not change — no LLM call', async () => {
    vacancies.findOne.mockResolvedValue({
      ...VACANCY,
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      vacancy_data: { title: 'x' },
      vacancy_text_hash: textHash(PAGE_TEXT)
    });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.UNCHANGED });
    expect(vacancies.update).toHaveBeenCalledWith(7, { vacancy_checked_at: expect.any(Date) as Date, vacancy_extract_failures: 0 });
    expect(extraction.extract).not.toHaveBeenCalled();
  });

  it('extracts a known page again when its text changed and tells the owner', async () => {
    vacancies.findOne.mockResolvedValue({
      ...VACANCY,
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      vacancy_data: { title: 'x' },
      vacancy_text_hash: 'old'
    });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.CHANGED });
    expect(events.vacancyChanged).toHaveBeenCalledWith(7);
  });

  it('reads the page of a vacancy the owner pasted for the first time: no change to tell of', async () => {
    vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_data: { title: 'Pasted' }, vacancy_text_hash: null });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.EXTRACTED });
    expect(vacancies.update).toHaveBeenCalledWith(7, expect.objectContaining({ vacancy_text_hash: textHash(PAGE_TEXT) }));
    expect(events.vacancyChanged).not.toHaveBeenCalled();
  });

  it('closes a vacancy the page says is closed', async () => {
    extraction.extract.mockResolvedValue({ data: { ...EXTRACTION, is_open: false }, model: 'm' });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.CLOSED });
    expect(vacancies.close).toHaveBeenCalledWith(7);
    expect(events.vacanciesClosed).toHaveBeenCalledWith([7]);
    expect(matching.matchVacancy).not.toHaveBeenCalled();
  });

  it('keeps the hash of the closed page of a vacancy never extracted, and closes it again without the LLM while it is the same', async () => {
    extraction.extract.mockResolvedValue({ data: { ...EXTRACTION, is_open: false }, model: 'm' });

    await subjectUnderTest.extract(7);

    expect(vacancies.update).toHaveBeenCalledWith(7, {
      vacancy_text_hash: textHash(PAGE_TEXT),
      vacancy_checked_at: expect.any(Date) as Date
    });

    extraction.extract.mockClear();
    vacancies.close.mockClear();
    vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_text_hash: textHash(PAGE_TEXT) });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: 'closed' });
    expect(extraction.extract).not.toHaveBeenCalled();
    expect(vacancies.close).toHaveBeenCalledWith(7);
  });

  it('lets the LLM read the closed page of a vacancy never extracted again once its text changed', async () => {
    vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_text_hash: 'closed page before' });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: 'extracted' });
    expect(extraction.extract).toHaveBeenCalledTimes(1);
  });

  it('closes an extracted vacancy the page says is closed, keeping the hash of its extraction', async () => {
    vacancies.findOne.mockResolvedValue({
      ...VACANCY,
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      vacancy_data: { title: 'x' },
      vacancy_text_hash: 'old'
    });
    extraction.extract.mockResolvedValue({ data: { ...EXTRACTION, is_open: false }, model: 'm' });

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: 'closed' });
    expect(vacancies.close).toHaveBeenCalledWith(7);
    expect(vacancies.update).not.toHaveBeenCalledWith(7, expect.objectContaining({ vacancy_text_hash: expect.anything() as string }));
  });

  it('closes a vacancy whose page is gone', async () => {
    crawler.fetchPage.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'careers.example.com/jobs/7: HTTP 404'));

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.CLOSED });
    expect(vacancies.close).toHaveBeenCalledWith(7);
  });

  it.each([
    [CrawlErrorCodeEnum.ROBOTS_DISALLOWED, 'robots.txt disallows the vacancy page'],
    [CrawlErrorCodeEnum.PRIVATE_ADDRESS, 'the vacancy link leads to a private network address']
  ])('skips a vacancy on %s, with the reason', async (code, reason) => {
    crawler.fetchPage.mockRejectedValue(new CrawlError(code, 'careers.example.com'));

    await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.SKIPPED });
    expect(vacancies.update).toHaveBeenCalledWith(7, { vacancy_stage: VacancyStageEnum.SKIPPED, vacancy_skip_reason: reason });
  });

  it('stops the source of a blocked vacancy page, tells the owner and passes the failure on', async () => {
    const failure = new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'careers.example.com: HTTP 403');

    crawler.fetchPage.mockRejectedValue(failure);

    await expect(subjectUnderTest.extract(7)).rejects.toBe(failure);
    expect(sources.markFailed).toHaveBeenCalledWith(1, failure.message, SourceStatusEnum.BLOCKED);
    expect(events.sourceBlocked).toHaveBeenCalledWith(1);
  });

  it('passes a transient failure and a foreign error on untouched', async () => {
    crawler.fetchPage.mockRejectedValueOnce(new CrawlError(CrawlErrorCodeEnum.FETCH_FAILED, 'timeout'));
    await expect(subjectUnderTest.extract(7)).rejects.toMatchObject({ code: CrawlErrorCodeEnum.FETCH_FAILED });

    crawler.fetchPage.mockRejectedValueOnce(new TypeError('bug'));
    await expect(subjectUnderTest.extract(7)).rejects.toThrow('bug');

    expect(vacancies.update).not.toHaveBeenCalled();
    expect(sources.markFailed).not.toHaveBeenCalled();
  });

  it('passes a transient LLM failure on without storing anything — it is not a property of the page', async () => {
    extraction.extract.mockRejectedValue(new Error('LLM_OUTPUT_TRUNCATED: extract answer reached max_tokens 4096'));

    await expect(subjectUnderTest.extract(7)).rejects.toThrow('LLM_OUTPUT_TRUNCATED');
    expect(vacancies.update).not.toHaveBeenCalled();
  });

  it('resets the count of failed reads on a successful extraction', async () => {
    vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_extract_failures: 2 });

    await subjectUnderTest.extract(7);

    expect(vacancies.update.mock.calls[0]?.[1]).toMatchObject({ vacancy_extract_failures: 0 });
  });

  describe('reads that give nothing usable', () => {
    it('counts an answer that failed the schema and passes the error on below the limit', async () => {
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_extract_failures: 1 });
      extraction.extract.mockRejectedValue(schemaFailure());

      await expect(subjectUnderTest.extract(7)).rejects.toThrow('LLM_OUTPUT_SCHEMA_INVALID');
      expect(vacancies.update).toHaveBeenCalledWith(7, { vacancy_extract_failures: 2 });
    });

    it('skips the vacancy at the limit with the failed fields, never their values, and ends the job without an error', async () => {
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_extract_failures: 2 });
      extraction.extract.mockRejectedValue(schemaFailure());

      await expect(subjectUnderTest.extract(7)).resolves.toEqual({ vacancyId: 7, outcome: 'skipped' });
      expect(vacancies.update).toHaveBeenCalledWith(7, {
        vacancy_stage: 'skipped',
        vacancy_skip_reason: 'no usable posting after 3 tries: the LLM answer failed the schema (title: too_small)',
        vacancy_extract_failures: 3
      });
      expect(matching.matchVacancy).not.toHaveBeenCalled();
    });

    it('sends no empty page to the LLM and counts it as a failed read', async () => {
      crawler.fetchPage.mockResolvedValue({ url: VACANCY.vacancy_url, status: 200, headers: {}, html: '<div id="app"></div>' });

      await expect(subjectUnderTest.extract(7)).rejects.toThrow('VACANCY_TEXT_EMPTY');
      expect(extraction.extract).not.toHaveBeenCalled();
      expect(vacancies.update).toHaveBeenCalledWith(7, { vacancy_extract_failures: 1 });
    });

    it('skips a page that stayed empty at the limit', async () => {
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_extract_failures: 2 });
      crawler.fetchPage.mockResolvedValue({ url: VACANCY.vacancy_url, status: 200, headers: {}, html: '<div id="app"></div>' });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: 'skipped' });
      expect(vacancies.update).toHaveBeenCalledWith(7, {
        vacancy_stage: 'skipped',
        vacancy_skip_reason: 'no usable posting after 3 tries: the page gave no text',
        vacancy_extract_failures: 3
      });
    });
  });

  describe('a vacancy of an applicant tracking system board', () => {
    const ATS_SOURCE = {
      source_is_active: true,
      source_id: 1,
      source_url: 'https://jobs.lever.co/Contoso',
      source_fetch_mode: SourceFetchModeEnum.ATS
    } as SourceRowType;

    beforeEach(() => {
      sources.findOne.mockResolvedValue(ATS_SOURCE);
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_url: 'https://jobs.lever.co/Contoso/a1', vacancy_external_id: 'a1' });
      atsClient.fetchPosting.mockResolvedValue('<main><p>Backend Developer</p><p>TypeScript required</p></main>');
    });

    it('reads the posting from the board API instead of the page', async () => {
      await expect(subjectUnderTest.extract(7)).resolves.toEqual({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.EXTRACTED });

      expect(registry.findOne).toHaveBeenCalledWith(ATSKindEnum.LEVER);
      expect(atsClient.fetchPosting).toHaveBeenCalledWith({
        board: { kind: ATSKindEnum.LEVER, board: 'Contoso', region: 'main' },
        externalId: 'a1',
        url: 'https://jobs.lever.co/Contoso/a1'
      });
      expect(crawler.fetchPage).not.toHaveBeenCalled();
      expect(extraction.extract).toHaveBeenCalledWith(PAGE_TEXT);
    });

    it('closes a vacancy whose posting is gone from the board', async () => {
      atsClient.fetchPosting.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'api.lever.co: HTTP 404'));

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.CLOSED });
      expect(vacancies.close).toHaveBeenCalledWith(7);
    });

    it('throws ATS_POSTING_UNKNOWN for a vacancy without a position id', async () => {
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_external_id: null });

      await expect(subjectUnderTest.extract(7)).rejects.toThrow('ATS_POSTING_UNKNOWN: vacancy 7 of source 1');
      expect(atsClient.fetchPosting).not.toHaveBeenCalled();
    });

    it('throws ATS_POSTING_UNKNOWN when the source link is not a board', async () => {
      sources.findOne.mockResolvedValue({ ...ATS_SOURCE, source_url: 'https://careers.example.com/jobs' });

      await expect(subjectUnderTest.extract(7)).rejects.toThrow('ATS_POSTING_UNKNOWN');
      expect(registry.findOne).not.toHaveBeenCalled();
    });
  });

  describe('a vacancy of a job alert', () => {
    const UNREAD_REASON = 'no description: the page of this site is never read (LinkedIn, Glassdoor)';

    const JOB_MAIL_SOURCE = {
      source_is_active: true,
      source_id: 25,
      source_url: 'mailto:@jobs.example.com',
      source_fetch_mode: SourceFetchModeEnum.JOB_MAIL
    } as SourceRowType;

    const LINKEDIN_VACANCY = {
      ...VACANCY,
      source_id: 25,
      vacancy_url: 'https://www.linkedin.com/jobs/view/4100000001/',
      vacancy_company: 'Northwind',
      vacancy_text_url: null
    } as VacancyRowType;

    beforeEach(() => {
      sources.findOne.mockResolvedValue(JOB_MAIL_SOURCE);
      vacancies.findOne.mockResolvedValue(LINKEDIN_VACANCY);
      atsClient.fetchPosting.mockResolvedValue('<main><p>Backend Developer</p><p>TypeScript required</p></main>');
    });

    it('fetches a career page link of an alert in the html mode', async () => {
      vacancies.findOne.mockResolvedValue({ ...LINKEDIN_VACANCY, vacancy_url: 'https://careers.example.com/jobs/7' });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.EXTRACTED });
      expect(crawler.fetchPage).toHaveBeenCalledWith('https://careers.example.com/jobs/7', SourceFetchModeEnum.HTML);
      expect(events.vacancyUnread).not.toHaveBeenCalled();
    });

    it('never opens a LinkedIn link: leaves it listed with the reason and hands the owner its card', async () => {
      await expect(subjectUnderTest.extract(7)).resolves.toEqual({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.NO_TEXT });
      expect(vacancies.update).toHaveBeenCalledWith(7, { vacancy_skip_reason: UNREAD_REASON });
      expect(events.vacancyUnread).toHaveBeenCalledWith(7);
      expect(crawler.fetchPage).not.toHaveBeenCalled();
      expect(atsClient.fetchPosting).not.toHaveBeenCalled();
      expect(extraction.extract).not.toHaveBeenCalled();
      expect(matching.matchVacancy).not.toHaveBeenCalled();
    });

    it('keeps what was extracted from a pasted text of a LinkedIn vacancy, with no card', async () => {
      vacancies.findOne.mockResolvedValue({
        ...VACANCY,
        vacancy_url: 'https://www.linkedin.com/jobs/view/555/',
        vacancy_data: { title: 'Pasted' }
      });

      await subjectUnderTest.extract(7, { force: true });

      expect(crawler.fetchPage).not.toHaveBeenCalled();
      expect(vacancies.update).not.toHaveBeenCalled();
      expect(events.vacancyUnread).not.toHaveBeenCalled();
    });

    it('never opens a Glassdoor link either', async () => {
      vacancies.findOne.mockResolvedValue({ ...LINKEDIN_VACANCY, vacancy_url: 'https://www.glassdoor.com/job-listing/index.htm?jl=5' });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.NO_TEXT });
      expect(events.vacancyUnread).toHaveBeenCalledWith(7);
      expect(crawler.fetchPage).not.toHaveBeenCalled();
    });

    it('reads the board posting of a LinkedIn vacancy that has its description link, with no card', async () => {
      vacancies.findOne.mockResolvedValue({
        ...LINKEDIN_VACANCY,
        vacancy_text_url: 'https://job-boards.greenhouse.io/northwind/jobs/42',
        vacancy_external_id: '42'
      });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.EXTRACTED });
      expect(atsClient.fetchPosting).toHaveBeenCalledWith({
        board: { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: 'main' },
        externalId: '42',
        url: 'https://job-boards.greenhouse.io/northwind/jobs/42'
      });
      expect(extraction.extract).toHaveBeenCalledWith(PAGE_TEXT);
      expect(events.vacancyUnread).not.toHaveBeenCalled();
    });

    it('reads a found posting on the EU host of Greenhouse from the board of the main region', async () => {
      vacancies.findOne.mockResolvedValue({
        ...LINKEDIN_VACANCY,
        vacancy_text_url: 'https://job-boards.eu.greenhouse.io/northwind/jobs/42',
        vacancy_external_id: '42'
      });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.EXTRACTED });
      expect(atsClient.fetchPosting).toHaveBeenCalledWith({
        board: { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: 'main' },
        externalId: '42',
        url: 'https://job-boards.eu.greenhouse.io/northwind/jobs/42'
      });
    });

    it('reads a found description that is not a known board as a page and warns', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      vacancies.findOne.mockResolvedValue({
        ...LINKEDIN_VACANCY,
        vacancy_text_url: 'https://careers.northwind.example/jobs/42',
        vacancy_external_id: '42'
      });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.EXTRACTED });
      expect(crawler.fetchPage).toHaveBeenCalledWith('https://careers.northwind.example/jobs/42', SourceFetchModeEnum.HTML);
      expect(atsClient.fetchPosting).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(expect.objectContaining({ vacancy_id: 7, host: 'careers.northwind.example' }));
    });

    it('reads a found board link without a position id as a page', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      vacancies.findOne.mockResolvedValue({
        ...LINKEDIN_VACANCY,
        vacancy_text_url: 'https://job-boards.greenhouse.io/northwind/jobs/42',
        vacancy_external_id: null
      });

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.EXTRACTED });
      expect(crawler.fetchPage).toHaveBeenCalledWith('https://job-boards.greenhouse.io/northwind/jobs/42', SourceFetchModeEnum.HTML);
      expect(atsClient.fetchPosting).not.toHaveBeenCalled();
    });

    it('skips a vacancy whose site refuses the crawler, leaving the mailing source alone', async () => {
      vacancies.findOne.mockResolvedValue({ ...LINKEDIN_VACANCY, vacancy_url: 'https://careers.example.com/jobs/7' });
      crawler.fetchPage.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'careers.example.com: HTTP 403'));

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.SKIPPED });
      expect(vacancies.update).toHaveBeenCalledWith(7, {
        vacancy_stage: VacancyStageEnum.SKIPPED,
        vacancy_skip_reason: 'the site of the vacancy refused the crawler (403, 429 or a challenge)'
      });
      expect(sources.markFailed).not.toHaveBeenCalled();
      expect(events.sourceBlocked).not.toHaveBeenCalled();
    });

    it('skips a vacancy added by its link whose site refuses the crawler, leaving the source of such vacancies alone', async () => {
      sources.findOne.mockResolvedValue({ ...JOB_MAIL_SOURCE, source_url: 'manual:', source_fetch_mode: SourceFetchModeEnum.MANUAL });
      vacancies.findOne.mockResolvedValue({ ...LINKEDIN_VACANCY, vacancy_url: 'https://careers.example.com/jobs/7' });
      crawler.fetchPage.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'careers.example.com: HTTP 403'));

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: VacancyExtractionOutcomeEnum.SKIPPED });
      expect(vacancies.update).toHaveBeenCalledWith(7, {
        vacancy_stage: VacancyStageEnum.SKIPPED,
        vacancy_skip_reason: 'the site of the vacancy refused the crawler (403, 429 or a challenge)'
      });
      expect(sources.markFailed).not.toHaveBeenCalled();
      expect(events.sourceBlocked).not.toHaveBeenCalled();
    });
  });

  describe('a vacancy page of a source that is not a board', () => {
    const HTML_SOURCE = { source_is_active: true, source_id: 1, source_fetch_mode: SourceFetchModeEnum.HTML } as SourceRowType;

    /**
     * A fetched page with the given HTML
     *
     * @param {string} html
     *
     * @returns {{ url: string; status: number; headers: Record<string, string>; html: string }}
     */
    function pageOf(html: string): { url: string; status: number; headers: Record<string, string>; html: string } {
      return { url: VACANCY.vacancy_url, status: 200, headers: {}, html };
    }

    beforeEach(() => {
      sources.findOne.mockResolvedValue(HTML_SOURCE);
    });

    it.each([
      ['Comeet', 'https://www.comeet.com/jobs/northwind/A1.B2C/backend-developer/C3.D4E', 'comeet', 'northwind/A1.B2C', 'C3.D4E'],
      ['Greenhouse', 'https://job-boards.greenhouse.io/northwind/jobs/4012345', 'greenhouse', 'northwind', '4012345'],
      [
        'Lever',
        'https://jobs.lever.co/northwind/0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b',
        'lever',
        'northwind',
        '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b'
      ]
    ])('reads a link to a %s position from the board, not the page', async (_name, url, kind, board, externalId) => {
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_url: url });
      atsClient.fetchPosting.mockResolvedValue('<main><p>Backend Developer</p><p>TypeScript required</p></main>');

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: 'extracted' });
      expect(registry.findOne).toHaveBeenCalledWith(kind);
      expect(atsClient.fetchPosting).toHaveBeenCalledWith({ board: { kind, board, region: 'main' }, externalId, url });
      expect(crawler.fetchPage).not.toHaveBeenCalled();
      expect(extraction.extract).toHaveBeenCalledWith(PAGE_TEXT);
    });

    it('closes a vacancy whose board position is gone', async () => {
      vacancies.findOne.mockResolvedValue({ ...VACANCY, vacancy_url: 'https://job-boards.greenhouse.io/northwind/jobs/4012345' });
      atsClient.fetchPosting.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'boards-api.greenhouse.io: HTTP 404'));

      await expect(subjectUnderTest.extract(7)).resolves.toMatchObject({ outcome: 'closed' });
    });

    it('reads the JSON-LD posting of a page instead of its body, without a browser', async () => {
      const posting = JSON.stringify({ '@type': 'JobPosting', title: 'Backend Developer', description: '<p>TypeScript required</p>' });

      crawler.fetchPage.mockResolvedValue(
        pageOf(`<body><div id="app"></div><script type="application/ld+json">${posting}</script></body>`)
      );

      await subjectUnderTest.extract(7);

      expect(crawler.fetchPage).toHaveBeenCalledTimes(1);
      expect(extraction.extract).toHaveBeenCalledWith(PAGE_TEXT);
    });

    it('reads a page whose plain HTML gives too little text again in a browser', async () => {
      crawler.fetchPage
        .mockResolvedValueOnce(pageOf('<main><p>Loading the position…</p></main>'))
        .mockResolvedValueOnce(pageOf('<main><p>Backend Developer</p><p>TypeScript required</p></main>'));

      await subjectUnderTest.extract(7);

      expect(crawler.fetchPage).toHaveBeenNthCalledWith(1, VACANCY.vacancy_url, 'html');
      expect(crawler.fetchPage).toHaveBeenNthCalledWith(2, VACANCY.vacancy_url, 'rendered');
      expect(extraction.extract).toHaveBeenCalledWith(PAGE_TEXT);
      expect(sources.setFetchMode).not.toHaveBeenCalled();
    });

    it('keeps a plain HTML page with exactly the minimum of text', async () => {
      crawler.fetchPage.mockResolvedValue(pageOf(`<main><p>${'x'.repeat(30)}</p></main>`));

      await subjectUnderTest.extract(7);

      expect(crawler.fetchPage).toHaveBeenCalledTimes(1);
    });

    it('reads a page one character short of the minimum again in a browser', async () => {
      crawler.fetchPage.mockResolvedValue(pageOf(`<main><p>${'x'.repeat(29)}</p></main>`));

      await subjectUnderTest.extract(7);

      expect(crawler.fetchPage).toHaveBeenCalledTimes(2);
    });

    it('reads the page of a job mail as plain HTML and in a browser when it is empty', async () => {
      sources.findOne.mockResolvedValue({ ...HTML_SOURCE, source_fetch_mode: SourceFetchModeEnum.JOB_MAIL });
      crawler.fetchPage
        .mockResolvedValueOnce(pageOf('<div id="app"></div>'))
        .mockResolvedValueOnce(pageOf('<main><p>Backend Developer</p><p>TypeScript required</p></main>'));

      await subjectUnderTest.extract(7);

      expect(crawler.fetchPage.mock.calls.map(([, mode]) => mode)).toEqual(['html', 'rendered']);
    });

    it('reads the page of a feed entry as plain HTML, never in the mode of its source', async () => {
      sources.findOne.mockResolvedValue({ ...HTML_SOURCE, source_fetch_mode: SourceFetchModeEnum.FEED });
      crawler.fetchPage.mockResolvedValue(pageOf('<main><p>Backend Developer</p><p>TypeScript required, five years of Node.js</p></main>'));

      await subjectUnderTest.extract(7);

      expect(crawler.fetchPage.mock.calls[0]?.[1]).toBe('html');
    });

    it('never reads a rendered page again', async () => {
      sources.findOne.mockResolvedValue({ ...HTML_SOURCE, source_fetch_mode: SourceFetchModeEnum.RENDERED });
      crawler.fetchPage.mockResolvedValue(pageOf('<div id="app"></div>'));

      await expect(subjectUnderTest.extract(7)).rejects.toThrow('VACANCY_TEXT_EMPTY');
      expect(crawler.fetchPage).toHaveBeenCalledTimes(1);
    });
  });
});
