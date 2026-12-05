'use client';

import { useTransition } from 'react';

import type { UIStatePageEnum } from '@job-agent/shared';

import { usePathname, useRouter } from '@/i18n/navigation';

import { rememberSearchAction } from './ui-state.actions';

/**
 * Pending state of a list and the way to open it with another query
 */
export interface IListAddress {
  /**
   * True while the list is read with the new query
   *
   * @var {boolean}
   */
  readonly isPending: boolean;

  /**
   * Open the list with a query, remembered first for a list of the menu
   *
   * @var {(query: string) => void}
   */
  readonly open: (query: string) => void;
}

/**
 * Open a list with another query in a transition — the current page stays on screen, dimmed, until the new one is
 * ready. The query of a list of the menu is remembered before the address changes, so a list opened again without a
 * query comes back with it; an empty query (the defaults) is remembered too, so a reset stays
 *
 * @param {UIStatePageEnum} [page] The list of the menu; none for a list inside another page
 *
 * @returns {IListAddress}
 */
export function useListAddress(page?: UIStatePageEnum): IListAddress {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  /**
   * Open the list with the query
   *
   * @param {string} query
   *
   * @returns {void}
   */
  function open(query: string): void {
    startTransition(async () => {
      if (page) {
        await rememberSearchAction(page, query);
      }

      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return { isPending, open };
}
