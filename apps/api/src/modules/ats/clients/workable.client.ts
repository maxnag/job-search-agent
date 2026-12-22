import { Injectable, Logger } from '@nestjs/common';

import { ATSKindEnum, ATSRegionEnum, SourceFetchModeEnum, WorkModeEnum } from '@job-agent/shared';

import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlPaceEnum } from '../../crawler/enums/crawl-pace.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { isBoardName } from '../helpers/a-t-s-name.helper.js';
import { clipATSPosition } from '../helpers/a-t-s-position.helper.js';
import { parseATSResponse, validItems } from '../helpers/a-t-s-response.helper.js';
import { postingHTML } from '../helpers/posting-h-t-m-l.helper.js';
import type { IATSAddresses } from '../interfaces/a-t-s-addresses.interface.js';
import type { IATSBoard } from '../interfaces/a-t-s-board.interface.js';
import type { IATSClient, IATSListing, IATSPosition, IATSPostingRequest } from '../interfaces/a-t-s-client.interface.js';
import { workableAccountSchema } from '../schemas/workable-account.schema.js';
import { type WorkableJobType, workableJobSchema } from '../schemas/workable-job.schema.js';

/**
 * Base of the public API with the published jobs of an account
 *
 * @type {string}
 */
const API_BASE = 'https://www.workable.com/api/accounts';

/**
 * Host of the Workable job boards
 *
 * @type {string}
 */
const BOARDS_HOST = 'apply.workable.com';

/**
 * Segment of a link before the id of a position
 *
 * @type {string}
 */
const JOB_SEGMENT = 'j';

/**
 * First segments of the links that lead to no board: a short link of a position, the API
 *
 * @type {ReadonlySet<string>}
 */
const RESERVED_SEGMENTS: ReadonlySet<string> = new Set([JOB_SEGMENT, 'api']);

/**
 * Where Workable is on the web: a board `apply.workable.com/<board>`, a position `/<board>/j/<shortcode>`. The short
 * link of a position, `/j/<shortcode>`, names no board. The discovery does not search for its boards, and no filler
 * knows its forms
 *
 * @type {IATSAddresses}
 */
export const WORKABLE_ADDRESSES: IATSAddresses = {
  kind: ATSKindEnum.WORKABLE,
  hosts: new Map([[BOARDS_HOST, ATSRegionEnum.MAIN]]),
  parseBoard: (_url, segments) =>
    isBoardName(segments[0]) && !RESERVED_SEGMENTS.has(segments[0]) ? { kind: ATSKindEnum.WORKABLE, board: segments[0] } : undefined,
  postingId: (_url, segments) => (segments[1] === JOB_SEGMENT ? segments[2] : undefined),
  boardURL: board => `https://${BOARDS_HOST}/${board.board}`,
  boardName: board => board
};

/**
 * Reads a Workable board through the public API of published jobs. One answer holds the whole board; a job open in
 * several places comes as a row per place, joined here into one position. The API has no request for a single job, so
 * a posting is read from the list with descriptions
 */
@Injectable()
export class WorkableClient implements IATSClient {
  /**
   * The system the client reads
   *
   * @var {ATSKindEnum}
   */
  readonly kind = ATSKindEnum.WORKABLE;

  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(WorkableClient.name);

  /**
   * @param {CrawlerService} crawlerService
   */
  constructor(private readonly crawlerService: CrawlerService) {}

  /**
   * Every published job of a board, with all its places
   *
   * @param {IATSBoard} board
   * @param {number} [timeoutMs]
   *
   * @throws {CrawlError} If the list was not fetched — `FETCH_HTTP_ERROR` for a board that does not exist
   * @throws {Error} `ATS_RESPONSE_INVALID` if the answer is not the job list
   *
   * @returns {Promise<IATSListing>}
   */
  async listPositions(board: IATSBoard, timeoutMs?: number): Promise<IATSListing> {
    const page = await this.crawlerService.fetchPage(accountURL(board), SourceFetchModeEnum.HTML, { timeoutMs, pace: CrawlPaceEnum.API });
    const account = parseATSResponse(page.html, workableAccountSchema, `Workable board ${board.board}`);
    const { valid, dropped } = validItems(account.jobs, workableJobSchema);

    if (dropped > 0) {
      this.logger.warn({ message: 'Board jobs dropped by the schema', kind: this.kind, board: board.board, dropped });
    }

    const rows = Map.groupBy(valid, job => job.shortcode);

    return { company: account.name ?? null, positions: [...rows.values()].flatMap(jobRows => jobPosition(board, jobRows) ?? []) };
  }

  /**
   * The posting of one job: title, places, employment type, work mode and department, then the description
   *
   * @param {IATSPostingRequest} request
   *
   * @throws {CrawlError} If the list was not fetched; `FETCH_HTTP_ERROR` for a job that is gone from it
   * @throws {Error} `ATS_RESPONSE_INVALID` if the answer is not the job list, or the row of the job does not match the
   * schema
   *
   * @returns {Promise<string>}
   */
  async fetchPosting(request: IATSPostingRequest): Promise<string> {
    const { board, externalId } = request;
    const page = await this.crawlerService.fetchPage(`${accountURL(board)}?details=true`, SourceFetchModeEnum.HTML, {
      pace: CrawlPaceEnum.API
    });
    const account = parseATSResponse(page.html, workableAccountSchema, `Workable board ${board.board}`);
    const { valid, dropped } = validItems(account.jobs, workableJobSchema);
    const rows = valid.filter(job => job.shortcode === externalId);
    const [job] = rows;

    if (!job) {
      if (dropped > 0) {
        throw new Error(`ATS_RESPONSE_INVALID: Workable job ${board.board}/${externalId} is not among the rows that match the schema`);
      }

      throw new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, `${request.url}: the board has no such job, the position is gone`);
    }

    return postingHTML(
      [job.title, account.name, locationText(rows), job.employment_type, workMode(job), job.department],
      [job.description ?? '']
    );
  }
}

/**
 * Address of the published jobs of a board
 *
 * @param {IATSBoard} board
 *
 * @returns {string}
 */
function accountURL(board: IATSBoard): string {
  return `${API_BASE}/${encodeURIComponent(board.board)}`;
}

/**
 * The position the rows of one job stand for: the fields of the first row, the places of all
 *
 * @param {IATSBoard} board
 * @param {readonly WorkableJobType[]} rows
 *
 * @returns {IATSPosition | undefined}
 */
function jobPosition(board: IATSBoard, rows: readonly WorkableJobType[]): IATSPosition | undefined {
  const [job] = rows;

  if (!job) {
    return undefined;
  }

  const places = shownLocations(rows).map(location => ({ country: location.countryCode ?? null, city: location.city ?? null }));

  return clipATSPosition({
    externalId: job.shortcode,
    url: `https://${BOARDS_HOST}/${board.board}/${JOB_SEGMENT}/${job.shortcode}/`,
    title: job.title,
    country: places[0]?.country ?? null,
    city: places[0]?.city ?? null,
    places,
    workMode: workMode(job),
    location: locationText(rows),
    department: job.department ?? null
  });
}

/**
 * The locations of all rows of a job, without the ones the company hides
 *
 * @param {readonly WorkableJobType[]} rows
 *
 * @returns {NonNullable<WorkableJobType['locations']>}
 */
function shownLocations(rows: readonly WorkableJobType[]): NonNullable<WorkableJobType['locations']> {
  return rows.flatMap(row => row.locations ?? []).filter(location => !location.hidden);
}

/**
 * The places of a job in one line, each once
 *
 * @param {readonly WorkableJobType[]} rows
 *
 * @returns {string}
 */
function locationText(rows: readonly WorkableJobType[]): string {
  const lines = shownLocations(rows).map(({ city, region, country }) => [city, region, country].filter(value => !!value).join(', '));

  return [...new Set(lines)].filter(line => line !== '').join('; ');
}

/**
 * Remote when the row says so; otherwise unknown — an office and a hybrid job look the same
 *
 * @param {WorkableJobType} job
 *
 * @returns {WorkModeEnum | null}
 */
function workMode(job: WorkableJobType): WorkModeEnum | null {
  return job.telecommuting ? WorkModeEnum.REMOTE : null;
}
