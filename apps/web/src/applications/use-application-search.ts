'use client';

import { useTransition } from 'react';

import { usePathname, useRouter } from '@/i18n/navigation';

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
 * Change the filters of the list of applications through the address, in a transition — as the list of vacancies does
 *
 * @param {ApplicationSearchType} search The filters of the page shown now
 *
 * @returns {IApplicationSearchControl}
 */
export function useApplicationSearch(search: ApplicationSearchType): IApplicationSearchControl {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  /**
   * Open the list with the changes
   *
   * @param {Partial<ApplicationSearchType>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<ApplicationSearchType>): void {
    const query = toApplicationQuery({ ...search, page: 1, ...changes }).toString();

    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return { isPending, update };
}
