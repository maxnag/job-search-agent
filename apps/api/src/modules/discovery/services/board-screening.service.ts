import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import { ATSListingService } from '../../search/services/a-t-s-listing.service.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import { positionPlaces } from '../helpers/position-place.helper.js';
import type { IScreenedBoard } from '../interfaces/screened-board.interface.js';

/**
 * Reads a board through the API of its system and screens its positions by code
 */
@Injectable()
export class BoardScreeningService {
  /**
   * @param {ATSListingService} atsListingService
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly atsListingService: ATSListingService,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * The positions of a board some profile wants by company and place. Only positions whose place is known may pass
   * (`positionPlaces`): the country from the field or the location text, and the work mode where it matters; the rest
   * are counted as unknown
   *
   * @param {IATSBoard} board
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @throws {CrawlError} If the board was not read
   * @throws {Error} `ATS_RESPONSE_INVALID` if its answer does not match the schema
   *
   * @returns {Promise<IScreenedBoard>}
   */
  async screen(board: IATSBoard, profiles: readonly IProfilePreferencesEntry[]): Promise<IScreenedBoard> {
    const listing = await this.atsListingService.fetchBoard(board, this.configService.get('DISCOVER_BOARD_TIMEOUT_MS', { infer: true }));
    const company = clipText(listing.company?.trim() || board.board, VACANCY_FIELD_LIMITS.company);
    const places = positionPlaces(listing.positions, profiles);

    return {
      company,
      positions: listing.positions.length,
      unknown: places.unknown,
      passing: this.atsListingService.passingPositions({ ...listing, positions: places.known }, company, profiles)
    };
  }
}
