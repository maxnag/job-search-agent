'use client';

import { useEffect } from 'react';

/**
 * Props of the address of a remembered list
 */
interface IRememberedAddressProps {
  /**
   * The remembered query the page was rendered with; undefined when the address already names its query
   *
   * @var {string | undefined}
   */
  readonly query: string | undefined;
}

/**
 * Puts the remembered query of a list into the address once the page shows it, through the history of the browser —
 * Next folds that into its router without asking the server, so the address and the filters agree and a repeated
 * effect requests nothing
 *
 * @param {IRememberedAddressProps} props
 *
 * @returns {null}
 */
export function RememberedAddress({ query }: Readonly<IRememberedAddressProps>): null {
  useEffect(() => {
    if (query && !window.location.search) {
      window.history.replaceState(null, '', `${window.location.pathname}?${query}`);
    }
  }, [query]);

  return null;
}
