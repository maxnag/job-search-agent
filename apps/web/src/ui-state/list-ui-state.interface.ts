import type { IUIState } from '@job-agent/shared';

import type { SearchParamsType } from '@/search/search-params.type';

/**
 * What a list of the menu renders with: the remembered state of the web and the query in force
 */
export interface IListUIState {
  /**
   * Everything the web remembered
   *
   * @var {IUIState}
   */
  readonly state: IUIState;

  /**
   * The query of the address, or the remembered one when the address has none
   *
   * @var {SearchParamsType}
   */
  readonly query: SearchParamsType;

  /**
   * The remembered query the page shows though the address has none — the address takes it in the browser; undefined
   * when the address is shown as it is
   *
   * @var {string | undefined}
   */
  readonly remembered: string | undefined;
}
