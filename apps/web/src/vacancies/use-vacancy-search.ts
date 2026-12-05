'use client';

import type { UIStatePageEnum } from '@job-agent/shared';

import { useListAddress } from '@/ui-state/use-list-address';

import type { IVacancySearchDefaults } from './vacancy-search-defaults.interface';
import { toVacancyQuery } from './vacancy-search.helper';
import type { VacancySearchType } from './vacancy-search.schema';

/**
 * What the list of vacancies needs to change its address
 */
interface IVacancySearchControl {
  /**
   * True while the page of the new address is loading
   *
   * @var {boolean}
   */
  readonly isPending: boolean;

  /**
   * Open the list with some filters changed — the first page, unless the page itself is the change
   *
   * @var {(changes: Partial<VacancySearchType>) => void}
   */
  readonly update: (changes: Partial<VacancySearchType>) => void;
}

/**
 * Change the filters of the list through the address: the server component reads them back and renders the new page.
 * The change runs in a transition — the current page stays on screen, dimmed, until the new one is ready
 *
 * @param {VacancySearchType} search The filters of the page shown now
 * @param {IVacancySearchDefaults} defaults The defaults of the list, left out of the address
 * @param {UIStatePageEnum} [page] The list of the menu whose query is remembered; none for the list of a company
 *
 * @returns {IVacancySearchControl}
 */
export function useVacancySearch(
  search: VacancySearchType,
  defaults: IVacancySearchDefaults,
  page?: UIStatePageEnum
): IVacancySearchControl {
  const { isPending, open } = useListAddress(page);

  /**
   * Open the list with the changes
   *
   * @param {Partial<VacancySearchType>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<VacancySearchType>): void {
    open(toVacancyQuery({ ...search, page: 1, ...changes }, defaults).toString());
  }

  return { isPending, update };
}
