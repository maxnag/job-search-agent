import { Injectable, Logger } from '@nestjs/common';

import {
  type IUIState,
  UIColorSchemeEnum,
  UIDeviceEnum,
  UIFilterPanelEnum,
  UIStatePageEnum,
  UI_STATE_COLOR_SCHEME_FIELD,
  UI_STATE_FILTERS_OPEN_FIELD_PREFIX,
  UI_STATE_REDIS_KEY,
  UI_STATE_SEARCH_FIELD_PREFIX
} from '@job-agent/shared';

import { RedisService } from '../../redis/services/redis.service.js';
import type { UIStateColorSchemeBodyType } from '../schemas/ui-state-color-scheme-body.schema.js';
import type { UIStateFiltersOpenBodyType } from '../schemas/ui-state-filters-open-body.schema.js';
import type { UIStateSearchBodyType } from '../schemas/ui-state-search-body.schema.js';

/**
 * Stored value of an open filter panel
 *
 * @type {string}
 */
const OPENED = '1';

/**
 * Stored value of a closed filter panel
 *
 * @type {string}
 */
const CLOSED = '0';

/**
 * The state of the web UI kept in one Redis hash: the last query of each list, the color scheme and each filter panel
 * per kind of screen. Redis not answering never breaks the web: a read gives the defaults, a write is lost with a
 * warning
 */
@Injectable()
export class UIStateAPIService {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(UIStateAPIService.name);

  /**
   * @param {RedisService} redisService
   */
  constructor(private readonly redisService: RedisService) {}

  /**
   * Everything remembered; the defaults when Redis does not answer
   *
   * @returns {Promise<IUIState>}
   */
  async findOne(): Promise<IUIState> {
    let fields: Record<string, string> = {};

    try {
      fields = await this.redisService.hashGetAll(UI_STATE_REDIS_KEY);
    } catch (error) {
      this.logger.warn({ message: 'UI state not read', reason: (error as Error).message });
    }

    const colorScheme = Object.values(UIColorSchemeEnum).find(scheme => scheme === fields[UI_STATE_COLOR_SCHEME_FIELD]);
    const searches: Partial<Record<UIStatePageEnum, string>> = {};
    const filtersOpen: Partial<Record<UIFilterPanelEnum, Partial<Record<UIDeviceEnum, boolean>>>> = {};

    for (const page of Object.values(UIStatePageEnum)) {
      const query = fields[`${UI_STATE_SEARCH_FIELD_PREFIX}${page}`];

      if (query !== undefined) {
        searches[page] = query;
      }
    }

    for (const panel of Object.values(UIFilterPanelEnum)) {
      for (const device of Object.values(UIDeviceEnum)) {
        const opened = fields[this.filtersOpenField(panel, device)];

        if (opened === OPENED || opened === CLOSED) {
          filtersOpen[panel] = { ...filtersOpen[panel], [device]: opened === OPENED };
        }
      }
    }

    return { color_scheme: colorScheme ?? UIColorSchemeEnum.AUTO, filters_open: filtersOpen, searches };
  }

  /**
   * Remember the query of a list
   *
   * @param {UIStateSearchBodyType} body
   *
   * @returns {Promise<void>}
   */
  async updateSearch(body: UIStateSearchBodyType): Promise<void> {
    await this.write(`${UI_STATE_SEARCH_FIELD_PREFIX}${body.page}`, body.query);
  }

  /**
   * Remember the color scheme
   *
   * @param {UIStateColorSchemeBodyType} body
   *
   * @returns {Promise<void>}
   */
  async updateColorScheme(body: UIStateColorSchemeBodyType): Promise<void> {
    await this.write(UI_STATE_COLOR_SCHEME_FIELD, body.colorScheme);
  }

  /**
   * Remember whether a filter panel is open on a kind of screen
   *
   * @param {UIStateFiltersOpenBodyType} body
   *
   * @returns {Promise<void>}
   */
  async updateFiltersOpen(body: UIStateFiltersOpenBodyType): Promise<void> {
    await this.write(this.filtersOpenField(body.panel, body.device), body.opened ? OPENED : CLOSED);
  }

  /**
   * Field of the hash a filter panel on a kind of screen is kept in
   *
   * @param {UIFilterPanelEnum} panel
   * @param {UIDeviceEnum} device
   *
   * @returns {string}
   */
  private filtersOpenField(panel: UIFilterPanelEnum, device: UIDeviceEnum): string {
    return `${UI_STATE_FILTERS_OPEN_FIELD_PREFIX}${panel}:${device}`;
  }

  /**
   * One field of the hash; a failed write is only a warning — the choice is shown, just not remembered
   *
   * @param {string} field
   * @param {string} value
   *
   * @returns {Promise<void>}
   */
  private async write(field: string, value: string): Promise<void> {
    try {
      await this.redisService.hashSet(UI_STATE_REDIS_KEY, field, value);
      this.logger.debug({ message: 'UI state remembered', field });
    } catch (error) {
      this.logger.warn({ message: 'UI state not remembered', field, reason: (error as Error).message });
    }
  }
}
