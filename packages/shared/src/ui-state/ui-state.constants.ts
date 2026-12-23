/**
 * Redis hash the web UI state lives in: one field per remembered choice
 *
 * @type {string}
 */
export const UI_STATE_REDIS_KEY = 'jsa:ui-state';

/**
 * Prefix of the field of the query of a list: `search:/vacancies`
 *
 * @type {string}
 */
export const UI_STATE_SEARCH_FIELD_PREFIX = 'search:';

/**
 * Field of the color scheme
 *
 * @type {string}
 */
export const UI_STATE_COLOR_SCHEME_FIELD = 'color_scheme';

/**
 * Prefix of the field of a filter panel on a kind of screen: `filters_open:vacancies:desktop`
 *
 * @type {string}
 */
export const UI_STATE_FILTERS_OPEN_FIELD_PREFIX = 'filters_open:';
