'use client';

import type { UIStatePageEnum } from '@job-agent/shared';

import { useListAddress } from '@/ui-state/use-list-address';

/**
 * What a paged list needs to change its address
 *
 * @template TSearch
 */
interface IListSearchControl<TSearch> {
  /**
   * True while the page of the new address is loading
   *
   * @var {boolean}
   */
  readonly isPending: boolean;

  /**
   * Open the list with some filters changed — the first page, unless the page itself is the change
   *
   * @var {(changes: Partial<TSearch>) => void}
   */
  readonly update: (changes: Partial<TSearch>) => void;
}

/**
 * Change the filters of a paged list through the address: the server component reads them back and renders the new
 * page. The change runs in a transition — the current page stays on screen, dimmed, until the new one is ready
 *
 * @param {TSearch} search The filters of the page shown now
 * @param {(search: TSearch) => URLSearchParams} toQuery Writes the filters as the query of the address
 * @param {UIStatePageEnum} [page] The list of the menu whose query is remembered; none for a list inside another page
 *
 * @template TSearch
 *
 * @returns {IListSearchControl<TSearch>}
 */
export function useListSearch<TSearch extends { readonly page: number }>(
  search: TSearch,
  toQuery: (search: TSearch) => URLSearchParams,
  page?: UIStatePageEnum
): IListSearchControl<TSearch> {
  const { isPending, open } = useListAddress(page);

  /**
   * Open the list with the changes
   *
   * @param {Partial<TSearch>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<TSearch>): void {
    open(toQuery({ ...search, page: 1, ...changes }).toString());
  }

  return { isPending, update };
}
