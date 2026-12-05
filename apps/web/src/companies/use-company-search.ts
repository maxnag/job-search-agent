'use client';

import { UIStatePageEnum } from '@job-agent/shared';

import { useListAddress } from '@/ui-state/use-list-address';

import { toCompanyQuery } from './company-search.helper';
import type { CompanySearchType } from './company-search.schema';

/**
 * What the list of companies needs to change its address
 */
interface ICompanySearchControl {
  /**
   * True while the page of the new address is loading
   *
   * @var {boolean}
   */
  readonly isPending: boolean;

  /**
   * Open the list with some filters changed — the first page, unless the page itself is the change
   *
   * @var {(changes: Partial<CompanySearchType>) => void}
   */
  readonly update: (changes: Partial<CompanySearchType>) => void;
}

/**
 * Change the filters of the list of companies through the address, in a transition — as the list of vacancies does;
 * its query is remembered
 *
 * @param {CompanySearchType} search The filters of the page shown now
 *
 * @returns {ICompanySearchControl}
 */
export function useCompanySearch(search: CompanySearchType): ICompanySearchControl {
  const { isPending, open } = useListAddress(UIStatePageEnum.COMPANIES);

  /**
   * Open the list with the changes
   *
   * @param {Partial<CompanySearchType>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<CompanySearchType>): void {
    open(toCompanyQuery({ ...search, page: 1, ...changes }).toString());
  }

  return { isPending, update };
}
