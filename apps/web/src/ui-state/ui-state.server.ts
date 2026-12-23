import 'server-only';

import { type IUIState, UIDeviceEnum, type UIFilterPanelEnum, type UIStatePageEnum } from '@job-agent/shared';

import { queryRecord } from '@/search/query-record.helper';
import type { SearchParamsType } from '@/search/search-params.type';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

import type { IFilterPanelFold } from './filter-panel-fold.interface';
import type { IListUIState } from './list-ui-state.interface';

/**
 * The remembered state of the web for a list of the menu and the query to render it with. A list opened without a
 * query and with a remembered one renders with that one at once — no redirect, so one request; the browser puts it
 * into the address afterward (`RememberedAddress`). A list opened with a query — a link from another section, the way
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
 * The fold of a filter panel on this kind of screen: as the owner left it, else open on a computer and closed on a phone
 *
 * @param {IUIState} state
 * @param {UIFilterPanelEnum} panel
 * @param {boolean} phone
 *
 * @returns {IFilterPanelFold}
 */
export function filterPanelFold(state: IUIState, panel: UIFilterPanelEnum, phone: boolean): IFilterPanelFold {
  const device = phone ? UIDeviceEnum.PHONE : UIDeviceEnum.DESKTOP;

  return { panel, device, opened: state.filters_open[panel]?.[device] ?? !phone };
}
