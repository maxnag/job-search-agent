'use client';

import { UIStatePageEnum } from '@job-agent/shared';

import { useListAddress } from '@/ui-state/use-list-address';

import { toApplicationQuery } from './application-search.helper';
import type { ApplicationSearchType } from './application-search.schema';

/**
 * What the list of applications needs to change its address
 */
interface IApplicationSearchControl {
  /**
   * True while the page of the new address is loading
   *
   * @var {boolean}
   */
  readonly isPending: boolean;

  /**
   * Open the list with some filters changed — the first page, unless the page itself is the change
   *
   * @var {(changes: Partial<ApplicationSearchType>) => void}
   */
  readonly update: (changes: Partial<ApplicationSearchType>) => void;
}

/**
 * Change the filters of the list of applications through the address, in a transition — as the list of vacancies does;
 * its query is remembered
 *
 * @param {ApplicationSearchType} search The filters of the page shown now
 *
 * @returns {IApplicationSearchControl}
 */
export function useApplicationSearch(search: ApplicationSearchType): IApplicationSearchControl {
  const { isPending, open } = useListAddress(UIStatePageEnum.APPLICATIONS);

  /**
   * Open the list with the changes
   *
   * @param {Partial<ApplicationSearchType>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<ApplicationSearchType>): void {
    open(toApplicationQuery({ ...search, page: 1, ...changes }).toString());
  }

  return { isPending, update };
}
