import 'server-only';

import { type IUIState, UIDeviceEnum, type UIStatePageEnum } from '@job-agent/shared';

import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

import type { IListUIState } from './list-ui-state.interface';
import type { SearchParamsType } from './search-params.type';

/**
 * A remembered query as a page receives a query: a key named twice gives the list of its values
 *
 * @param {string} query
 *
 * @returns {SearchParamsType}
 */
function queryRecord(query: string): SearchParamsType {
  const params = new URLSearchParams(query);
  const record: SearchParamsType = {};

  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);

    record[key] = values.length > 1 ? values : values[0];
  }

  return record;
}

/**
 * The remembered state of the web for a list of the menu and the query to render it with. A list opened without a
 * query and with a remembered one renders with that one at once — no redirect, so one request; the browser puts it
 * into the address afterwards (`RememberedAddress`). A list opened with a query — a link from another section, the way
 * back from a record — shows it as it is
 *
 * @param {UIStatePageEnum} page
 * @param {SearchParamsType} searchParams
 *
 * @returns {Promise<IListUIState>}
 */
export async function listUIState(page: UIStatePageEnum, searchParams: SearchParamsType): Promise<IListUIState> {
  const state = await uiStateAPI.find();
  const remembered = state.searches[page];

  if (remembered && Object.keys(searchParams).length === 0) {
    return { state, query: queryRecord(remembered), remembered };
  }

  return { state, query: searchParams, remembered: undefined };
}

/**
 * Whether the filter panel opens on this kind of screen: as the owner left it, else open on a computer and closed on a
 * phone
 *
 * @param {IUIState} state
 * @param {boolean} phone
 *
 * @returns {boolean}
 */
export function filtersOpened(state: IUIState, phone: boolean): boolean {
  return state.filters_open[phone ? UIDeviceEnum.PHONE : UIDeviceEnum.DESKTOP] ?? !phone;
}
