import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { SourceFetchModeEnum, SourceStatusEnum, VacancyStageEnum, isUnlistedFetchMode } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import { parseATSPosting } from '../../ats/helpers/a-t-s-posting.helper.js';
import { ATSClientRegistry } from '../../ats/services/a-t-s-client.registry.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { isNoFetchURL } from '../../job-mail/helpers/job-mail-link.helper.js';
import type { ISchemaResult } from '../../llm/interfaces/l-l-m-client.interface.js';
import { toStoredVacancyData } from '../../matching/helpers/vacancy-data.helper.js';
import type { IMatchRun } from '../../matching/interfaces/match-run.interface.js';
import { VacancyMatchingService } from '../../matching/services/vacancy-matching.service.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { UNREAD_VACANCY_REASON } from '../../vacancies/constants/vacancy-skip-reason.constants.js';
import type { IExtractionOrigin } from '../../vacancies/interfaces/extraction-origin.interface.js';
import type { IVacancyData } from '../../vacancies/interfaces/vacancy-data.interface.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import type { VacancyUpdateType } from '../../vacancies/interfaces/vacancy-update.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { VacancyExtractionOutcomeEnum } from '../enums/vacancy-extraction-outcome.enum.js';
import { jobPostingHTML } from '../helpers/job-posting-h-t-m-l.helper.js';
import { schemaFailureFields } from '../helpers/schema-failure.helper.js';
import { normalizeVacancyExtraction } from '../helpers/vacancy-normalization.helper.js';
import { textHash, vacancyPageText } from '../helpers/vacancy-text.helper.js';
import type { IVacancyExtractionSummary } from '../interfaces/vacancy-extraction-summary.interface.js';
import type { VacancyExtractionType } from '../schemas/vacancy-extraction.schema.js';
import { VacancyExtractionService } from './vacancy-extraction.service.js';

/**
 * Stages a vacancy is extracted at — a vacancy closed or dropped meanwhile is left alone
 *
 * @type {ReadonlySet<VacancyStageEnum>}
 */
const EXTRACTABLE_STAGES: ReadonlySet<VacancyStageEnum> = new Set([VacancyStageEnum.LISTED, VacancyStageEnum.EXTRACTED]);

/**
 * Fetch mode of a vacancy page whose source is not a page — its row is gone, or it is a job mail or a feed
 *
 * @type {SourceFetchModeEnum}
 */
const SOURCE_FALLBACK_MODE = SourceFetchModeEnum.HTML;

/**
 * Fetch modes of a source whose vacancy pages are read in the same mode as its listing
 *
 * @type {ReadonlySet<SourceFetchModeEnum>}
 */
const PAGE_MODES: ReadonlySet<SourceFetchModeEnum> = new Set([SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED]);

/**
 * Skip reason of a vacancy page the site's robots.txt forbids
 *
 * @type {string}
 */
const ROBOTS_SKIP_REASON = 'robots.txt disallows the vacancy page';

/**
 * Skip reason of a vacancy link to the owner's machine, the LAN or the cloud metadata endpoint
 *
 * @type {string}
 */
const PRIVATE_ADDRESS_SKIP_REASON = 'the vacancy link leads to a private network address';

/**
 * Skip reason of a vacancy of a source without a listing whose site refused the crawler — the source is not stopped by it
 *
 * @type {string}
 */
const SITE_REFUSED_SKIP_REASON = 'the site of the vacancy refused the crawler (403, 429 or a challenge)';

/**
 * What a read that gave no text of the vacancy page counts as
 *
 * @type {string}
 */
const NO_TEXT_FAILURE = 'the page gave no text';

/**
 * Why a vacancy whose page says the position is closed is closed
 *
 * @type {string}
 */
const CLOSED_PAGE_REASON = 'the page says the position is closed';

/**
 * Crawl refusals that drop a vacancy for good, with the reason the report shows
 *
 * @type {ReadonlyMap<CrawlErrorCodeEnum, string>}
 */
const SKIPPING_ERRORS: ReadonlyMap<CrawlErrorCodeEnum, string> = new Map([
  [CrawlErrorCodeEnum.ROBOTS_DISALLOWED, ROBOTS_SKIP_REASON],
  [CrawlErrorCodeEnum.PRIVATE_ADDRESS, PRIVATE_ADDRESS_SKIP_REASON]
]);

/**
 * Extracts a vacancy from its page: fetched politely in the mode of its source (a vacancy of an `ats` source from its
 * posting on the board; a vacancy of a site the crawler never opens — LinkedIn, Glassdoor — from its description
 * link when it has one, otherwise not at all and the owner gets its card), reduced to text, hashed — the same
 * text costs no LLM call — extracted, normalized onto the skill dictionary, stored and matched against every
 * profile; new `fit` and `almost` verdicts are handed to the notifications. A page that is gone or says
 * the position is closed the vacancy. A link of another source to a position on a Comeet, Greenhouse, Lever or
 * Workable board is read from that board; a page read as plain HTML that gives too little text is read again in a browser. A
 * vacancy that gives nothing usable — no text, or an LLM answer that fails the schema — `VACANCY_EXTRACT_MAX_FAILURES`
 * times in a row is skipped
 */
@Injectable()
export class VacancyExtractionOrchestrator {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(VacancyExtractionOrchestrator.name);

  /**
   * @param {CrawlerService} crawlerService
   * @param {ATSClientRegistry} atsClientRegistry
   * @param {VacancyExtractionService} vacancyExtractionService
   * @param {VacancyMatchingService} vacancyMatchingService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {VacancyRepository} vacancyRepository
   * @param {SourceRepository} sourceRepository
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly crawlerService: CrawlerService,
    private readonly atsClientRegistry: ATSClientRegistry,
    private readonly vacancyExtractionService: VacancyExtractionService,
    private readonly vacancyMatchingService: VacancyMatchingService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly vacancyRepository: VacancyRepository,
    private readonly sourceRepository: SourceRepository,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Extract one vacancy; the vacancy of a switched-off source waits at its stage unless forced — asked before anything
   * is requested and again before the LLM
   *
   * @param {number} vacancyId
   * @param {IExtractionOrigin} [origin]
   *
   * @throws {Error} `VACANCY_NOT_FOUND` if there is no such vacancy
   * @throws {CrawlError} If the page was not fetched for a reason that neither closes nor skips the vacancy
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or `VACANCY_TEXT_EMPTY` below the limit of failures, or a transient LLM / database error
   *
   * @returns {Promise<IVacancyExtractionSummary>}
   */
  async extract(vacancyId: number, origin: IExtractionOrigin = {}): Promise<IVacancyExtractionSummary> {
    const vacancy = await this.vacancyRepository.findOne(vacancyId);

    if (!vacancy) {
      throw new Error(`VACANCY_NOT_FOUND: ${vacancyId}`);
    }

    if (!EXTRACTABLE_STAGES.has(vacancy.vacancy_stage)) {
      this.logger.debug({ message: 'Vacancy not extracted', vacancy_id: vacancyId, stage: vacancy.vacancy_stage });

      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.SKIPPED };
    }

    if (await this.isSwitchedOff(vacancy, origin)) {
      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.SKIPPED };
    }

    const readable = await this.withText(vacancy);

    if (!readable) {
      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.NO_TEXT };
    }

    const page = await this.fetchVacancy(readable);

    if (page.outcome) {
      return { vacancyId, outcome: page.outcome };
    }

    return this.processPage(readable, page.html, origin);
  }

  /**
   * Store what was extracted from a vacancy and match it against every profile — the owner is told by the caller
   *
   * @param {VacancyRowType} vacancy
   * @param {IVacancyData} extracted
   * @param {VacancyUpdateType} columns What else the caller knows of the vacancy
   *
   * @returns {Promise<IMatchRun>}
   */
  async storeExtraction(vacancy: VacancyRowType, extracted: IVacancyData, columns: VacancyUpdateType): Promise<IMatchRun> {
    const values = {
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      vacancy_skip_reason: null,
      vacancy_data: { ...toStoredVacancyData(extracted) },
      vacancy_level: extracted.level,
      vacancy_country: extracted.country,
      vacancy_city: extracted.city,
      vacancy_work_mode: extracted.workMode,
      vacancy_checked_at: new Date(),
      vacancy_extract_failures: 0,
      ...columns
    };

    await this.vacancyRepository.update(vacancy.vacancy_id, values);

    return this.vacancyMatchingService.matchVacancy({ ...vacancy, ...values });
  }

  /**
   * Whether the source that asked for the vacancy is switched off now
   *
   * @param {VacancyRowType} vacancy
   * @param {IExtractionOrigin} origin
   *
   * @returns {Promise<boolean>}
   */
  private async isSwitchedOff(vacancy: VacancyRowType, origin: IExtractionOrigin): Promise<boolean> {
    if (origin.force) {
      return false;
    }

    const sourceId = origin.sourceId ?? vacancy.source_id;
    const source = await this.sourceRepository.findOne(sourceId);

    if (!source || source.source_is_active) {
      return false;
    }

    this.logger.debug({ message: 'Vacancy of a switched-off source not extracted', vacancy_id: vacancy.vacancy_id, source_id: sourceId });

    return true;
  }

  /**
   * The vacancy ready to be read. A vacancy of a site the crawler never opens has nothing to read: it waits as `listed`
   * with the reason, and the owner gets its card with what its listing said — unless its text was pasted by the owner:
   * then it keeps what was extracted
   *
   * @param {VacancyRowType} vacancy
   *
   * @returns {Promise<VacancyRowType | undefined>} Undefined when there is nothing to read
   */
  private async withText(vacancy: VacancyRowType): Promise<VacancyRowType | undefined> {
    if (vacancy.vacancy_text_url || !isNoFetchURL(vacancy.vacancy_url)) {
      return vacancy;
    }

    if (vacancy.vacancy_data !== null) {
      this.logger.debug({ message: 'Vacancy of a pasted text left as it is', vacancy_id: vacancy.vacancy_id });

      return undefined;
    }

    await this.vacancyRepository.update(vacancy.vacancy_id, { vacancy_skip_reason: UNREAD_VACANCY_REASON });
    await this.pipelineEventsService.vacancyUnread(vacancy.vacancy_id);

    return undefined;
  }

  /**
   * Fetch the vacancy in the way of its source — its page, or its posting on the board of an `ats` source; a vacancy
   * that is gone is closed, a page robots.txt forbids is skipped, a refusal of the site stops the source
   *
   * @param {VacancyRowType} vacancy
   *
   * @throws {CrawlError} For a transient failure, or after the source is stopped
   * @throws {Error} `ATS_POSTING_UNKNOWN` or `ATS_RESPONSE_INVALID` for a vacancy of an `ats` source
   *
   * @returns {Promise<{ html: string; outcome?: undefined } | { outcome: VacancyExtractionOutcomeEnum }>}
   */
  private async fetchVacancy(
    vacancy: VacancyRowType
  ): Promise<{ html: string; outcome?: undefined } | { outcome: VacancyExtractionOutcomeEnum }> {
    const source = await this.sourceRepository.findOne(vacancy.source_id);

    try {
      return { html: await this.loadVacancy(vacancy, source) };
    } catch (error) {
      if (!(error instanceof CrawlError)) {
        throw error;
      }

      if (error.code === CrawlErrorCodeEnum.FETCH_HTTP_ERROR) {
        await this.close(vacancy.vacancy_id, error.message);

        return { outcome: VacancyExtractionOutcomeEnum.CLOSED };
      }

      const skipReason = SKIPPING_ERRORS.get(error.code);

      if (skipReason) {
        await this.vacancyRepository.update(vacancy.vacancy_id, {
          vacancy_stage: VacancyStageEnum.SKIPPED,
          vacancy_skip_reason: skipReason
        });

        return { outcome: VacancyExtractionOutcomeEnum.SKIPPED };
      }

      if (error.code === CrawlErrorCodeEnum.SOURCE_BLOCKED && source && isUnlistedFetchMode(source.source_fetch_mode)) {
        await this.vacancyRepository.update(vacancy.vacancy_id, {
          vacancy_stage: VacancyStageEnum.SKIPPED,
          vacancy_skip_reason: SITE_REFUSED_SKIP_REASON
        });

        return { outcome: VacancyExtractionOutcomeEnum.SKIPPED };
      }

      if (error.code === CrawlErrorCodeEnum.SOURCE_BLOCKED) {
        await this.sourceRepository.markFailed(vacancy.source_id, error.message, SourceStatusEnum.BLOCKED);
        await this.pipelineEventsService.sourceBlocked(vacancy.source_id);
      }

      throw error;
    }
  }

  /**
   * The HTML of a vacancy: the posting from a board — of an `ats` source, the description link of a vacancy of a site
   * the crawler never opens, or the board a link of another source leads to —, the page fetched in the mode
   * of the source otherwise; a job mail source reads its vacancy pages as plain HTML. A description link that is not
   * a position of a known board is read as a page
   *
   * @param {VacancyRowType} vacancy
   * @param {SourceRowType | undefined} source
   *
   * @throws {CrawlError} If the page or the posting was not fetched
   * @throws {Error} `ATS_POSTING_UNKNOWN` if the source URL is not a board or the vacancy has no position id
   * @throws {Error} `ATS_RESPONSE_INVALID` if the posting does not match its schema
   *
   * @returns {Promise<string>}
   */
  private async loadVacancy(vacancy: VacancyRowType, source: SourceRowType | undefined): Promise<string> {
    if (vacancy.vacancy_text_url) {
      return this.loadDescription(vacancy, vacancy.vacancy_text_url);
    }

    if (source?.source_fetch_mode === SourceFetchModeEnum.ATS) {
      return this.loadPosting(vacancy, source.source_url, vacancy.vacancy_url);
    }

    const posting = parseATSPosting(vacancy.vacancy_url);

    if (posting) {
      const { externalId, ...board } = posting;

      return this.atsClientRegistry.findOne(board.kind).fetchPosting({ board, externalId, url: vacancy.vacancy_url });
    }

    const mode = source && PAGE_MODES.has(source.source_fetch_mode) ? source.source_fetch_mode : SOURCE_FALLBACK_MODE;

    return this.loadPage(vacancy, mode);
  }

  /**
   * The HTML of a vacancy page — its JSON-LD posting when it has one; a page read as plain HTML that has none and gives
   * less than `VACANCY_MIN_TEXT_CHARS` of text is read again in a browser, the source keeps its mode
   *
   * @param {VacancyRowType} vacancy
   * @param {SourceFetchModeEnum} mode
   * @param {string} [url] The page to read instead of the vacancy link
   *
   * @throws {CrawlError} If the page was not fetched
   *
   * @returns {Promise<string>}
   */
  private async loadPage(vacancy: VacancyRowType, mode: SourceFetchModeEnum, url = vacancy.vacancy_url): Promise<string> {
    const page = await this.crawlerService.fetchPage(url, mode);
    const posting = jobPostingHTML(page.html);

    if (posting) {
      return posting;
    }

    const characters = vacancyPageText(page.html, this.configService.get('VACANCY_TEXT_MAX_CHARS', { infer: true })).length;

    if (mode !== SourceFetchModeEnum.HTML || characters >= this.configService.get('VACANCY_MIN_TEXT_CHARS', { infer: true })) {
      return page.html;
    }

    const rendered = await this.crawlerService.fetchPage(url, SourceFetchModeEnum.RENDERED);

    this.logger.debug({ message: 'Vacancy page read again in a browser', vacancy_id: vacancy.vacancy_id, characters });

    return jobPostingHTML(rendered.html) ?? rendered.html;
  }

  /**
   * The posting of a vacancy on a board
   *
   * @param {VacancyRowType} vacancy
   * @param {string} boardURL Any link to the board or to one of its positions
   * @param {string} url Address of the posting
   *
   * @throws {CrawlError} If the posting was not fetched
   * @throws {Error} `ATS_POSTING_UNKNOWN` if the link is not a board or the vacancy has no position id
   * @throws {Error} `ATS_RESPONSE_INVALID` if the posting does not match its schema
   *
   * @returns {Promise<string>}
   */
  private async loadPosting(vacancy: VacancyRowType, boardURL: string, url: string): Promise<string> {
    const board = parseATSBoard(boardURL);

    if (!board || !vacancy.vacancy_external_id) {
      throw new Error(`ATS_POSTING_UNKNOWN: vacancy ${vacancy.vacancy_id} of source ${vacancy.source_id} has no board or position id`);
    }

    return this.atsClientRegistry.findOne(board.kind).fetchPosting({ board, externalId: vacancy.vacancy_external_id, url });
  }

  /**
   * The HTML of the description a vacancy of a site the crawler never opens was found on: the posting from its board,
   * or the page itself when the link is not a position of a known board
   *
   * @param {VacancyRowType} vacancy
   * @param {string} textURL
   *
   * @throws {CrawlError} If the posting or the page was not fetched
   * @throws {Error} `ATS_RESPONSE_INVALID` if the posting does not match its schema
   *
   * @returns {Promise<string>}
   */
  private async loadDescription(vacancy: VacancyRowType, textURL: string): Promise<string> {
    if (parseATSBoard(textURL) && vacancy.vacancy_external_id) {
      return this.loadPosting(vacancy, textURL, textURL);
    }

    this.logger.warn({
      message: 'Description link is not a known board, read as a page',
      vacancy_id: vacancy.vacancy_id,
      host: URL.parse(textURL)?.hostname ?? null
    });

    return this.loadPage(vacancy, SourceFetchModeEnum.HTML, textURL);
  }

  /**
   * Extract and store the text of a fetched vacancy, unless it has not changed. A vacancy extracted without a hash had
   * its text pasted by the owner: its page is read for the first time, which is not a change
   *
   * @param {VacancyRowType} vacancy
   * @param {string} html
   * @param {IExtractionOrigin} origin
   *
   * @returns {Promise<IVacancyExtractionSummary>}
   */
  private async processPage(vacancy: VacancyRowType, html: string, origin: IExtractionOrigin): Promise<IVacancyExtractionSummary> {
    const vacancyId = vacancy.vacancy_id;
    const text = vacancyPageText(html, this.configService.get('VACANCY_TEXT_MAX_CHARS', { infer: true }));
    const hash = textHash(text);
    const wasExtracted = vacancy.vacancy_data !== null;
    const wasRead = wasExtracted && vacancy.vacancy_text_hash !== null;

    if (wasExtracted && hash === vacancy.vacancy_text_hash) {
      await this.vacancyRepository.update(vacancyId, { vacancy_checked_at: new Date(), vacancy_extract_failures: 0 });
      this.logger.debug({ message: 'Vacancy unchanged', vacancy_id: vacancyId });

      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.UNCHANGED };
    }

    if (!wasExtracted && hash === vacancy.vacancy_text_hash) {
      this.logger.debug({ message: 'Closed page unchanged', vacancy_id: vacancyId });
      await this.closeAsRead(vacancyId, hash);

      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.CLOSED };
    }

    if (await this.isSwitchedOff(vacancy, origin)) {
      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.SKIPPED };
    }

    if (text === '') {
      return this.countFailure(vacancy, NO_TEXT_FAILURE, new Error(`VACANCY_TEXT_EMPTY: the page of vacancy ${vacancyId} gave no text`));
    }

    let extraction: ISchemaResult<VacancyExtractionType>;

    try {
      extraction = await this.vacancyExtractionService.extract(text);
    } catch (error) {
      const fields = schemaFailureFields(error);

      if (fields === undefined) {
        throw error;
      }

      return this.countFailure(vacancy, `the LLM answer failed the schema (${fields})`, error);
    }

    const { data, model } = extraction;

    if (!data.is_open) {
      if (wasExtracted) {
        await this.close(vacancyId, CLOSED_PAGE_REASON);
      } else {
        await this.closeAsRead(vacancyId, hash);
      }

      return { vacancyId, outcome: VacancyExtractionOutcomeEnum.CLOSED };
    }

    const extracted = normalizeVacancyExtraction(data, model);
    const matched = await this.storeExtraction(vacancy, extracted, { vacancy_text_hash: hash });

    if (wasRead) {
      await this.pipelineEventsService.vacancyChanged(vacancyId);
    }

    await this.pipelineEventsService.vacanciesMatched(matched.notifiableMatchIds);

    const outcome = wasRead ? VacancyExtractionOutcomeEnum.CHANGED : VacancyExtractionOutcomeEnum.EXTRACTED;

    this.logger.log({
      message: 'Vacancy extracted',
      vacancy_id: vacancyId,
      outcome,
      model,
      required: extracted.requiredLanguages.length,
      hebrew: extracted.hebrew,
      ...matched.verdicts,
      characters: text.length
    });

    return { vacancyId, outcome };
  }

  /**
   * Count a read that gave nothing usable: below `VACANCY_EXTRACT_MAX_FAILURES` the error goes on, at the limit the
   * vacancy is skipped with the reason and scans no longer queue it
   *
   * @param {VacancyRowType} vacancy
   * @param {string} reason What the read gave — paths and codes, never text of the site
   * @param {unknown} error
   *
   * @throws {unknown} The error, below the limit
   *
   * @returns {Promise<IVacancyExtractionSummary>}
   */
  private async countFailure(vacancy: VacancyRowType, reason: string, error: unknown): Promise<IVacancyExtractionSummary> {
    const vacancyId = vacancy.vacancy_id;
    const failures = vacancy.vacancy_extract_failures + 1;

    if (failures < this.configService.get('VACANCY_EXTRACT_MAX_FAILURES', { infer: true })) {
      await this.vacancyRepository.update(vacancyId, { vacancy_extract_failures: failures });

      throw error;
    }

    await this.vacancyRepository.update(vacancyId, {
      vacancy_stage: VacancyStageEnum.SKIPPED,
      vacancy_skip_reason: `no usable posting after ${failures} tries: ${reason}`,
      vacancy_extract_failures: failures
    });
    this.logger.log({ message: 'Vacancy skipped: no usable posting', vacancy_id: vacancyId, failures, reason });

    return { vacancyId, outcome: VacancyExtractionOutcomeEnum.SKIPPED };
  }

  /**
   * Close a vacancy never extracted whose page says the position is closed, and keep the hash of the page: while the
   * listing still shows the position, the next scans close it again without the LLM. An extracted vacancy keeps the hash
   * of its extraction — the same hash would take a reopened page for unchanged
   *
   * @param {number} vacancyId
   * @param {string} hash Hash of the text of the page
   *
   * @returns {Promise<void>}
   */
  private async closeAsRead(vacancyId: number, hash: string): Promise<void> {
    await this.vacancyRepository.update(vacancyId, { vacancy_text_hash: hash, vacancy_checked_at: new Date() });
    await this.close(vacancyId, CLOSED_PAGE_REASON);
  }

  /**
   * Close a vacancy that is gone and tell the owner if they heard of it
   *
   * @param {number} vacancyId
   * @param {string} reason
   *
   * @returns {Promise<void>}
   */
  private async close(vacancyId: number, reason: string): Promise<void> {
    await this.vacancyRepository.close(vacancyId);
    await this.pipelineEventsService.vacanciesClosed([vacancyId]);
    this.logger.log({ message: 'Vacancy closed', vacancy_id: vacancyId, reason });
  }
}
