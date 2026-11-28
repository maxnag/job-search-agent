'use client';

import { useTransition } from 'react';

import { usePathname, useRouter } from '@/i18n/navigation';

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
 * Change the filters of the list of companies through the address, in a transition — as the list of vacancies does
 *
 * @param {CompanySearchType} search The filters of the page shown now
 *
 * @returns {ICompanySearchControl}
 */
export function useCompanySearch(search: CompanySearchType): ICompanySearchControl {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  /**
   * Open the list with the changes
   *
   * @param {Partial<CompanySearchType>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<CompanySearchType>): void {
    const query = toCompanyQuery({ ...search, page: 1, ...changes }).toString();

    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return { isPending, update };
}
