import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { ATSKindEnum, ATSRegionEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { CrawlPaceEnum } from '../../crawler/enums/crawl-pace.enum.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { isBoardName } from '../helpers/a-t-s-name.helper.js';
import { atsWorkMode, clipATSPosition } from '../helpers/a-t-s-position.helper.js';
import { parseATSResponse, validItems } from '../helpers/a-t-s-response.helper.js';
import { escapeHTML, postingHTML } from '../helpers/posting-h-t-m-l.helper.js';
import type { IATSAddresses } from '../interfaces/a-t-s-addresses.interface.js';
import type { IATSBoard } from '../interfaces/a-t-s-board.interface.js';
import type { IATSClient, IATSListing, IATSPostingRequest } from '../interfaces/a-t-s-client.interface.js';
import { leverPostingSchema } from '../schemas/lever-posting.schema.js';

/**
 * Base of the Lever Postings API in each region — the regions share no data: one site name is another site there
 *
 * @type {Readonly<Record<ATSRegionEnum, string>>}
 */
const API_BASES: Readonly<Record<ATSRegionEnum, string>> = {
  [ATSRegionEnum.MAIN]: 'https://api.lever.co/v0/postings',
  [ATSRegionEnum.EU]: 'https://api.eu.lever.co/v0/postings'
};

/**
 * The posting list of the Lever Postings API; each posting is checked on its own
 *
 * @type {z.ZodArray}
 */
const POSTING_LIST = z.array(z.unknown());

/**
 * Host of the Lever job boards in each region
 *
 * @type {Readonly<Record<ATSRegionEnum, string>>}
 */
const BOARDS_HOSTS: Readonly<Record<ATSRegionEnum, string>> = {
  [ATSRegionEnum.MAIN]: 'jobs.lever.co',
  [ATSRegionEnum.EU]: 'jobs.eu.lever.co'
};

/**
 * The site a web search is narrowed to: the whole domain, so that the boards of every region are found
 *
 * @type {string}
 */
const SEARCH_SITE = 'lever.co';

/**
 * Where Lever is on the web: a board `jobs.lever.co/<board>` (`jobs.eu.lever.co` in the EU region), a position
 * `/<board>/<id>`, its form `/<board>/<id>/apply`
 *
 * @type {IATSAddresses}
 */
export const LEVER_ADDRESSES: IATSAddresses = {
  kind: ATSKindEnum.LEVER,
  hosts: new Map(Object.values(ATSRegionEnum).map(region => [BOARDS_HOSTS[region], region])),
  searchSite: SEARCH_SITE,
  parseBoard: (_url, segments) => (isBoardName(segments[0]) ? { kind: ATSKindEnum.LEVER, board: segments[0] } : undefined),
  postingId: (_url, segments) => segments[1],
  boardURL: board => `https://${BOARDS_HOSTS[board.region]}/${board.board}`,
  boardName: board => board,
  applyFormURL: (board, externalId) =>
    `https://${BOARDS_HOSTS[board.region]}/${encodeURIComponent(board.board)}/${encodeURIComponent(externalId)}/apply`
};

/**
 * Reads a Lever job site through the public Postings API. Site names are case-sensitive; the API gives the country and
 * the work mode as fields, but no company name
 */
@Injectable()
export class LeverClient implements IATSClient {
  /**
   * The system the client reads
   *
   * @var {ATSKindEnum}
   */
  readonly kind = ATSKindEnum.LEVER;

  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(LeverClient.name);

  /**
   * @param {CrawlerService} crawlerService
   */
  constructor(private readonly crawlerService: CrawlerService) {}

  /**
   * Every published posting of a site, from the API of its region
   *
   * @param {IATSBoard} board
   * @param {number} [timeoutMs]
   *
   * @throws {CrawlError} If the list was not fetched — `FETCH_HTTP_ERROR` for a site that does not exist
   * @throws {Error} `ATS_RESPONSE_INVALID` if the answer is not the posting list
   *
   * @returns {Promise<IATSListing>}
   */
  async listPositions(board: IATSBoard, timeoutMs?: number): Promise<IATSListing> {
    const url = `${API_BASES[board.region]}/${encodeURIComponent(board.board)}?mode=json`;
    const page = await this.crawlerService.fetchPage(url, SourceFetchModeEnum.HTML, { timeoutMs, pace: CrawlPaceEnum.API });
    const list = parseATSResponse(page.html, POSTING_LIST, `Lever site ${board.board}`);
    const { valid, dropped } = validItems(list, leverPostingSchema);

    if (dropped > 0) {
      this.logger.warn({ message: 'Board jobs dropped by the schema', kind: this.kind, board: board.board, region: board.region, dropped });
    }

    return {
      company: null,
      positions: valid.map(posting =>
        clipATSPosition({
          externalId: posting.id,
          url: posting.hostedUrl,
          title: posting.text,
          country: posting.country ?? null,
          city: null,
          workMode: atsWorkMode(posting.workplaceType),
          location: posting.categories?.allLocations?.join('; ') || posting.categories?.location || null,
          department: posting.categories?.team ?? posting.categories?.department ?? null
        })
      )
    };
  }

  /**
   * The posting of one position, from the API of the region of its site: title, locations, commitment, work mode and
   * team, then the description, its lists and the closing part
   *
   * @param {IATSPostingRequest} request
   *
   * @throws {CrawlError} If the posting was not fetched — `FETCH_HTTP_ERROR` for a posting that is gone
   * @throws {Error} `ATS_RESPONSE_INVALID` if the answer is not a posting
   *
   * @returns {Promise<string>}
   */
  async fetchPosting(request: IATSPostingRequest): Promise<string> {
    const board = request.board;
    const url = `${API_BASES[board.region]}/${encodeURIComponent(board.board)}/${encodeURIComponent(request.externalId)}?mode=json`;
    const page = await this.crawlerService.fetchPage(url, SourceFetchModeEnum.HTML, { pace: CrawlPaceEnum.API });
    const posting = parseATSResponse(page.html, leverPostingSchema, `Lever posting ${board.board}/${request.externalId}`);
    const categories = posting.categories;

    return postingHTML(
      [
        posting.text,
        categories?.allLocations?.join('; ') || categories?.location,
        categories?.commitment,
        posting.workplaceType,
        categories?.team ?? categories?.department
      ],
      [
        posting.description ?? '',
        ...(posting.lists ?? []).map(list => `<h3>${escapeHTML(list.text)}</h3>${list.content}`),
        posting.additional ?? ''
      ]
    );
  }
}
