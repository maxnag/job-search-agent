import { Injectable, Logger } from '@nestjs/common';

import { boardURL, parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { IATSListing, IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { ATSClientRegistry } from '../../ats/services/a-t-s-client.registry.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import { listingSkipReason } from '../helpers/listing-filter.helper.js';
import { askedLinks, listingLink, rememberedDuplicate, storedPosition } from '../helpers/listing-memory.helper.js';
import { placePosition } from '../helpers/position-place.helper.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { IProfilePreferencesEntry } from '../interfaces/profile-preferences-entry.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ListingExtractionService } from './listing-extraction.service.js';

/**
 * Separator of the fields given to the LLM next to a title
 *
 * @type {string}
 */
const CONTEXT_SEPARATOR = ' · ';

/**
 * The listing of an `ats` source: the board gives the positions with their place as fields, code drops the ones no
 * profile wants by company and place, the LLM classifies only the rest by title — role family and level. A field of
 * the board wins over the LLM reading of the same field
 */
@Injectable()
export class ATSListingService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ATSListingService.name);

  /**
   * @param {ListingExtractionService} listingExtractionService
   * @param {ATSClientRegistry} atsClientRegistry
   */
  constructor(
    private readonly listingExtractionService: ListingExtractionService,
    private readonly atsClientRegistry: ATSClientRegistry
  ) {}

  /**
   * Every published position of the board of a source
   *
   * @param {SourceRowType} source
   *
   * @throws {Error} `SOURCE_URL_NOT_ATS` if the source URL is not a board of a supported system
   * @throws {CrawlError} If the board was not fetched
   * @throws {Error} `ATS_RESPONSE_INVALID` if the answer of the board does not match its schema
   *
   * @returns {Promise<IATSListing>}
   */
  async fetch(source: SourceRowType): Promise<IATSListing> {
    return this.fetchBoard(this.board(source));
  }

  /**
   * Every published position of a board
   *
   * @param {IATSBoard} board
   * @param {number} [timeoutMs] Limit of the request instead of the crawler's own
   *
   * @throws {CrawlError} If the board was not fetched
   * @throws {Error} `ATS_RESPONSE_INVALID` if the answer of the board does not match its schema
   *
   * @returns {Promise<IATSListing>}
   */
  async fetchBoard(board: IATSBoard, timeoutMs?: number): Promise<IATSListing> {
    return this.atsClientRegistry.findOne(board.kind).listPositions(board, timeoutMs);
  }

  /**
   * How many positions of a board some profile wants by company and place — the screening that needs no LLM
   *
   * @param {IATSListing} listing
   * @param {string} company
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @returns {number}
   */
  countPassing(listing: IATSListing, company: string, profiles: readonly IProfilePreferencesEntry[]): number {
    return this.passingPositions(listing, company, profiles).length;
  }

  /**
   * The positions of a board some profile wants by company and place, each in the place that profile searches in
   *
   * @param {IATSListing} listing
   * @param {string} company
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @returns {IATSPosition[]}
   */
  passingPositions(listing: IATSListing, company: string, profiles: readonly IProfilePreferencesEntry[]): IATSPosition[] {
    return listing.positions
      .map(position => placePosition(position, profiles))
      .filter(position => listingSkipReason(listedPosition(position, company), profiles) === undefined);
  }

  /**
   * The positions of a board some profile wants by company, place, role and level: the LLM reads the role and level
   * of the titles that pass by company and place — as a scan does — and the rules of the profiles decide. A title the
   * LLM gives no reading for keeps an unknown role and passes, as in a scan
   *
   * @param {IATSBoard} board
   * @param {IATSListing} listing
   * @param {string} company
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM error
   *
   * @returns {Promise<IATSPosition[]>}
   */
  async passingRoles(
    board: IATSBoard,
    listing: IATSListing,
    company: string,
    profiles: readonly IProfilePreferencesEntry[]
  ): Promise<IATSPosition[]> {
    const passing = this.passingPositions(listing, company, profiles);

    if (passing.length === 0) {
      return [];
    }

    const classification = await this.listingExtractionService.classify(
      boardURL(board),
      passing.map(position => linkCandidate(position)),
      company,
      false
    );
    const byURL = new Map(classification.positions.map(reading => [reading.url, reading]));

    return passing.filter(position => {
      const listed = listedPosition(position, company);
      const reading = byURL.get(position.url);

      return listingSkipReason(reading ? mergeReading(listed, reading) : listed, profiles) === undefined;
    });
  }

  /**
   * Positions of a fetched board: the ones dropped by company and place as they are; a vacancy of the source the LLM
   * has read under the same title takes its role family and level from the database, a duplicate of another vacancy
   * whose position has not changed from its stored reading; only the rest is classified by the LLM. The board lists
   * only postings, so a position the LLM did not return is kept unclassified and counted as read — an unknown field
   * never drops a position, its page is read in full. A board answers with the whole list, so
   * it has no gaps
   *
   * @param {SourceRowType} source
   * @param {IATSListing} listing
   * @param {readonly IProfilePreferencesEntry[]} profiles
   * @param {IListingMemory} memory
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if an answer of the LLM does not match the schema
   *
   * @returns {Promise<IListingExtraction>}
   */
  async classify(
    source: SourceRowType,
    listing: IATSListing,
    profiles: readonly IProfilePreferencesEntry[],
    memory: IListingMemory
  ): Promise<IListingExtraction> {
    const company = clipText(listing.company?.trim() || source.source_name, VACANCY_FIELD_LIMITS.company);
    const listed = listing.positions
      .map(position => placePosition(position, profiles))
      .map(position => ({ board: position, listed: listedPosition(position, company) }));
    const dropped = listed.filter(item => listingSkipReason(item.listed, profiles) !== undefined).map(item => item.listed);
    const kept = listed.filter(item => !dropped.includes(item.listed));
    const reused = kept.flatMap(item => {
      const vacancy = memory.vacancies.get(item.listed.url);

      return vacancy && isSameTitle(vacancy.title, item.listed.title) ? [mergeReading(item.listed, storedPosition(vacancy))] : [];
    });
    const reusedURLs = new Set(reused.map(position => position.url));
    const remembered = kept.flatMap(item => {
      const duplicate = reusedURLs.has(item.listed.url)
        ? undefined
        : rememberedDuplicate(listingLink(linkCandidate(item.board)), memory.duplicates);

      return duplicate ? [mergeReading(item.listed, duplicate)] : [];
    });
    const rememberedURLs = new Set(remembered.map(position => position.url));
    const unread = kept.filter(item => !reusedURLs.has(item.listed.url) && !rememberedURLs.has(item.listed.url));
    const asked = unread.map(item => listingLink(linkCandidate(item.board)));
    const { askedNew, askedChanged } = askedLinks(asked, memory.storedHashes);
    const classification = await this.listingExtractionService.classify(
      boardURL(this.board(source)),
      unread.map(item => linkCandidate(item.board)),
      company,
      false
    );
    const byURL = new Map(classification.positions.map(reading => [reading.url, reading]));
    const listingReadAt = new Date();
    const read = unread.map(item => {
      const reading = byURL.get(item.listed.url);

      return reading ? mergeReading(item.listed, reading) : { ...item.listed, listingReadAt };
    });
    const unclassified = unread.length - byURL.size;

    if (unread.length > 0 && byURL.size === 0) {
      this.logger.warn({
        message: 'Board answer named no posting, positions kept unclassified',
        source_id: source.source_id,
        unclassified
      });
    }

    this.logger.debug({
      message: 'Board classified',
      source_id: source.source_id,
      positions: listed.length,
      dropped_before_llm: dropped.length,
      reused: reused.length,
      remembered: remembered.length,
      asked_new: askedNew,
      asked_changed: askedChanged,
      classified: byURL.size,
      unclassified
    });

    return {
      pages: 1,
      links: listed.length,
      positions: [...dropped, ...reused, ...remembered, ...read],
      reused: reused.length + remembered.length,
      ignoredURLs: [],
      notPostings: [],
      readLinks: asked,
      rememberedURLs: [...rememberedURLs],
      gaps: []
    };
  }

  /**
   * The board of a source
   *
   * @param {SourceRowType} source
   *
   * @throws {Error} `SOURCE_URL_NOT_ATS` if the URL is not a board of a supported system
   *
   * @returns {IATSBoard}
   */
  private board(source: SourceRowType): IATSBoard {
    const board = parseATSBoard(source.source_url);

    if (!board) {
      throw new Error(`SOURCE_URL_NOT_ATS: source ${source.source_id} has fetch mode ats, its URL is not a supported board`);
    }

    return board;
  }
}

/**
 * A board position as a listed position, not classified yet
 *
 * @param {IATSPosition} position
 * @param {string} company
 *
 * @returns {IListedPosition}
 */
function listedPosition(position: IATSPosition, company: string): IListedPosition {
  return {
    url: position.url,
    externalId: position.externalId,
    title: position.title,
    company,
    country: position.country,
    city: position.city,
    workMode: position.workMode,
    roleFamily: null,
    level: null
  };
}

/**
 * The link the LLM reads for a position: its title, and its location, department and work mode around it
 *
 * @param {IATSPosition} position
 *
 * @returns {ILinkCandidate}
 */
function linkCandidate(position: IATSPosition): ILinkCandidate {
  const context = [position.location, position.department, position.workMode].filter(value => !!value).join(CONTEXT_SEPARATOR);

  return { url: position.url, text: position.title, context };
}

/**
 * True when a title is the one stored, but for the case and the spaces around it
 *
 * @param {string} stored
 * @param {string} title
 *
 * @returns {boolean}
 */
function isSameTitle(stored: string, title: string): boolean {
  return stored.trim().toLowerCase() === title.trim().toLowerCase();
}

/**
 * A position with the role family and level the LLM read — on this scan or an earlier one —, and its place where the
 * board gave none
 *
 * @param {IListedPosition} position
 * @param {IListedPosition} reading
 *
 * @returns {IListedPosition}
 */
function mergeReading(position: IListedPosition, reading: IListedPosition): IListedPosition {
  return {
    ...position,
    country: position.country ?? reading.country,
    city: position.city ?? reading.city,
    workMode: position.workMode ?? reading.workMode,
    roleFamily: reading.roleFamily,
    level: reading.level,
    listingReadAt: reading.listingReadAt
  };
}
