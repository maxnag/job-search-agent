'use client';

import { createContext, useContext } from 'react';

/**
 * Request id of the page as the server rendered it
 *
 * @type {React.Context<string | null>}
 */
const RequestIdContext = createContext<string | null>(null);

/**
 * Props of the provider
 */
interface IRequestIdProviderProps {
  /**
   * Request id of the page
   *
   * @var {string}
   */
  readonly requestId: string;

  /**
   * The page
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * Gives the client components the request id of the page — the error page shows it
 *
 * @param {IRequestIdProviderProps} props
 *
 * @returns {React.JSX.Element}
 */
export function RequestIdProvider({ requestId, children }: IRequestIdProviderProps): React.JSX.Element {
  return <RequestIdContext value={requestId}>{children}</RequestIdContext>;
}

/**
 * Request id of the page, if the server gave one
 *
 * @returns {string | null}
 */
export function useRequestId(): string | null {
  return useContext(RequestIdContext);
}
