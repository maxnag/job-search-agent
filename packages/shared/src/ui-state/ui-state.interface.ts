import type { UIColorSchemeEnum } from './ui-color-scheme.enum.js';
import type { UIDeviceEnum } from './ui-device.enum.js';
import type { UIFilterPanelEnum } from './ui-filter-panel.enum.js';
import type { UIStatePageEnum } from './ui-state-page.enum.js';

/**
 * What the web UI remembered of the owner's choices; a choice never made is left out
 */
export interface IUIState {
  /**
   * Color scheme; `auto` when none was chosen
   *
   * @var {UIColorSchemeEnum}
   */
  readonly color_scheme: UIColorSchemeEnum;

  /**
   * Whether each filter panel is open, per kind of screen
   *
   * @var {Partial<Record<UIFilterPanelEnum, Partial<Record<UIDeviceEnum, boolean>>>>}
   */
  readonly filters_open: Partial<Record<UIFilterPanelEnum, Partial<Record<UIDeviceEnum, boolean>>>>;

  /**
   * The last query of each list, without `?`; an empty one is the defaults
   *
   * @var {Partial<Record<UIStatePageEnum, string>>}
   */
  readonly searches: Partial<Record<UIStatePageEnum, string>>;
}

/**
 * The query of a list the owner chose, sent to the API
 */
export interface IUIStateSearchRequest {
  /**
   * The list
   *
   * @var {UIStatePageEnum}
   */
  readonly page: UIStatePageEnum;

  /**
   * Its query without `?`; empty for the defaults
   *
   * @var {string}
   */
  readonly query: string;
}

/**
 * The color scheme the owner chose, sent to the API
 */
export interface IUIStateColorSchemeRequest {
  /**
   * The scheme
   *
   * @var {UIColorSchemeEnum}
   */
  readonly color_scheme: UIColorSchemeEnum;
}

/**
 * A filter panel opened or closed on a kind of screen, sent to the API
 */
export interface IUIStateFiltersOpenRequest {
  /**
   * The panel
   *
   * @var {UIFilterPanelEnum}
   */
  readonly panel: UIFilterPanelEnum;

  /**
   * The kind of screen
   *
   * @var {UIDeviceEnum}
   */
  readonly device: UIDeviceEnum;

  /**
   * True when the panel is open
   *
   * @var {boolean}
   */
  readonly opened: boolean;
}
