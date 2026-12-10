import { Injectable, Logger } from '@nestjs/common';

import { SourceFetchModeEnum } from '@job-agent/shared';

import { boardURL, parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { IATSListing } from '../../ats/interfaces/a-t-s-client.interface.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IFetchedPage } from '../../crawler/interfaces/fetched-page.interface.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import { SourceRegistrationErrorCodeEnum } from '../enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from '../errors/source-registration.error.js';
import { parseFeed } from '../helpers/feed.helper.js';
import { looksLikePosting, similarSources } from '../helpers/source-warning.helper.js';
import type { ISourceRegistrationRequest, ISourceRegistrationResult } from '../interfaces/source-registration.interface.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ATSListingService } from './a-t-s-listing.service.js';
import { ProfilePreferencesService } from './profile-preferences.service.js';

/**
 * Protocols a career page may have
 *
 * @type {ReadonlySet<string>}
 */
const WEB_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);

/**
 * Code at the start of the message of an error for a board answer of an unknown shape
 *
 * @type {string}
 */
const ATS_RESPONSE_INVALID_PREFIX = 'ATS_RESPONSE_INVALID';

/**
 * Status of a page that is there
 *
 * @type {number}
 */
const HTTP_OK = 200;

/**
 * Why a page was not read, in words for the owner
 *
 * @type {Readonly<Record<CrawlErrorCodeEnum, string>>}
 */
const PAGE_REASONS: Readonly<Record<CrawlErrorCodeEnum, string>> = {
  [CrawlErrorCodeEnum.INVALID_URL]: 'the link leads to an address that is not http(s)',
  [CrawlErrorCodeEnum.ROBOTS_DISALLOWED]: 'robots.txt of the site forbids the page',
  [CrawlErrorCodeEnum.SOURCE_BLOCKED]: 'the site refused the crawler',
  [CrawlErrorCodeEnum.FETCH_FAILED]: 'the site did not answer',
  [CrawlErrorCodeEnum.FETCH_HTTP_ERROR]: 'the page answered with an error',
  [CrawlErrorCodeEnum.PRIVATE_ADDRESS]: 'the link leads to a private address'
};

/**
 * Status in the message of a crawl error
 *
 * @type {RegExp}
 */
const HTTP_STATUS_PATTERN = /HTTP \d{3}/;

/**
 * Adds a career page as a source: a link to an applicant tracking system becomes the canonical URL of its board with
 * fetch mode `ats`, read once to show what it holds; any other page becomes an `html` source as given, once
 * it has answered 200
 */
@Injectable()
export class SourceRegistrationService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SourceRegistrationService.name);

  /**
   * @param {ATSListingService} atsListingService
   * @param {CrawlerService} crawlerService
   * @param {ProfilePreferencesService} profilePreferencesService
   * @param {SourceRepository} sourceRepository
   */
  constructor(
    private readonly atsListingService: ATSListingService,
    private readonly crawlerService: CrawlerService,
    private readonly profilePreferencesService: ProfilePreferencesService,
    private readonly sourceRepository: SourceRepository
  ) {}

  /**
   * Add a source, or name the one that already has the URL
   *
   * @param {ISourceRegistrationRequest} request
   *
   * @throws {SourceRegistrationError} `SOURCE_URL_INVALID` if the link is not an http(s) URL, `SOURCE_BOARD_UNREADABLE`
   * if the board was not read, `SOURCE_PAGE_UNREADABLE` if the page did not answer 200 — the source is not added
   *
   * @returns {Promise<ISourceRegistrationResult>}
   */
  async add(request: ISourceRegistrationRequest): Promise<ISourceRegistrationResult> {
    const board = parseATSBoard(request.url);

    return board ? this.addBoard(board, request.name) : this.addPage(request);
  }

  /**
   * Add the board of an applicant tracking system, after reading it once
   *
   * @param {IATSBoard} board
   * @param {string | undefined} name
   *
   * @throws {SourceRegistrationError} `SOURCE_BOARD_UNREADABLE` if the board was not read
   *
   * @returns {Promise<ISourceRegistrationResult>}
   */
  private async addBoard(board: IATSBoard, name: string | undefined): Promise<ISourceRegistrationResult> {
    const url = boardURL(board);
    const existing = await this.sourceRepository.findByURL(url);

    if (existing) {
      return { source: existing, created: false, board };
    }

    const listing = await this.fetchBoard(board);
    const company = clipText(name?.trim() || listing.company?.trim() || board.board, VACANCY_FIELD_LIMITS.company);
    const profiles = await this.profilePreferencesService.findAll();
    const passing = this.atsListingService.countPassing(listing, company, profiles);
    const result = await this.create({ url, name: company }, SourceFetchModeEnum.ATS);

    const located = listing.positions.filter(position => position.country !== null).length;

    return { ...result, board, positions: listing.positions.length, passing, located };
  }

  /**
   * Read a board before it is added
   *
   * @param {IATSBoard} board
   *
   * @throws {SourceRegistrationError} `SOURCE_BOARD_UNREADABLE` if the board was not fetched or its answer is of an
   * unknown shape
   *
   * @returns {Promise<IATSListing>}
   */
  private async fetchBoard(board: IATSBoard): Promise<IATSListing> {
    try {
      return await this.atsListingService.fetchBoard(board);
    } catch (error) {
      if (error instanceof CrawlError || (error instanceof Error && error.message.startsWith(ATS_RESPONSE_INVALID_PREFIX))) {
        throw new SourceRegistrationError(SourceRegistrationErrorCodeEnum.SOURCE_BOARD_UNREADABLE, error.message, { cause: error });
      }

      throw error;
    }
  }

  /**
   * Add a career page that is not a board — fetched as plain HTML, read once to know that it is there; a page that
   * answers an RSS or Atom feed is added as a feed
   *
   * @param {ISourceRegistrationRequest} request
   *
   * @throws {SourceRegistrationError} `SOURCE_URL_INVALID` if the link is not an http(s) URL, `SOURCE_PAGE_UNREADABLE`
   * if the page did not answer 200 or is a feed without entries
   *
   * @returns {Promise<ISourceRegistrationResult>}
   */
  private async addPage(request: ISourceRegistrationRequest): Promise<ISourceRegistrationResult> {
    const parsed = URL.parse(request.url);

    if (!parsed || !WEB_PROTOCOLS.has(parsed.protocol)) {
      throw new SourceRegistrationError(SourceRegistrationErrorCodeEnum.SOURCE_URL_INVALID, `${request.url} is not an http(s) link`);
    }

    const existing = await this.sourceRepository.findByURL(parsed.href);

    if (existing) {
      return { source: existing, created: false };
    }

    const page = await this.assertPage(parsed.href);
    const entries = parseFeed(page.html, page.url);

    if (entries?.length === 0) {
      throw new SourceRegistrationError(SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE, 'the feed has no entries');
    }

    const name = clipText(request.name?.trim() || parsed.hostname.replace(/^www\./, ''), VACANCY_FIELD_LIMITS.company);

    if (entries) {
      const result = await this.create({ url: parsed.href, name }, SourceFetchModeEnum.FEED);

      return result.created ? { ...result, entries: entries.length } : result;
    }

    const result = await this.create({ url: parsed.href, name }, SourceFetchModeEnum.HTML);

    return result.created ? { ...result, looksLikePosting: looksLikePosting(parsed.href) } : result;
  }

  /**
   * Request a page once, as the crawler does, and refuse it unless it answers 200, redirects followed
   *
   * @param {string} url
   *
   * @throws {SourceRegistrationError} `SOURCE_PAGE_UNREADABLE` if the page did not answer 200
   *
   * @returns {Promise<IFetchedPage>}
   */
  private async assertPage(url: string): Promise<IFetchedPage> {
    let page: IFetchedPage;

    try {
      page = await this.crawlerService.fetchPage(url, SourceFetchModeEnum.HTML);
    } catch (error) {
      if (!(error instanceof CrawlError)) {
        throw error;
      }

      const answered = HTTP_STATUS_PATTERN.exec(error.message)?.[0];
      const reason = answered === undefined ? PAGE_REASONS[error.code] : `${PAGE_REASONS[error.code]} (${answered})`;

      throw new SourceRegistrationError(SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE, reason, { cause: error });
    }

    if (page.status !== HTTP_OK) {
      throw new SourceRegistrationError(
        SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE,
        `the page answered HTTP ${page.status} instead of ${HTTP_OK}`
      );
    }

    return page;
  }

  /**
   * Insert the source and find the ones that look like the same company, or return the one that won the URL meanwhile
   *
   * @param {Required<ISourceRegistrationRequest>} values
   * @param {SourceFetchModeEnum} mode
   *
   * @throws {Error} `SOURCE_NOT_FOUND` if the URL is taken but its row is gone
   *
   * @returns {Promise<ISourceRegistrationResult>}
   */
  private async create(values: Required<ISourceRegistrationRequest>, mode: SourceFetchModeEnum): Promise<ISourceRegistrationResult> {
    const created = await this.sourceRepository.create({ source_url: values.url, source_name: values.name, source_fetch_mode: mode });

    if (created) {
      this.logger.log({ message: 'Source added', source_id: created.source_id, mode });

      const similar = similarSources(created, await this.sourceRepository.findAll());

      return { source: created, created: true, similar };
    }

    const existing = await this.sourceRepository.findByURL(values.url);

    if (!existing) {
      throw new Error(`SOURCE_NOT_FOUND: ${values.url}`);
    }

    return { source: existing, created: false };
  }
}
