import { createNavigation } from 'next-intl/navigation';
import type { ComponentProps } from 'react';

import { LinkPendingHint } from '@/components/link-pending-hint';

import { routing } from './routing';

/**
 * Link, router and address helpers that keep the language segment of the address
 */
const navigation = createNavigation(routing);

export const { redirect, usePathname, useRouter, getPathname } = navigation;

/**
 * Props of a link of the web UI: those of the language-aware link, without a choice of prefetching
 */
type LinkPropsType = Omit<ComponentProps<typeof navigation.Link>, 'prefetch'>;

/**
 * The link of the web UI. It never prefetches its page — neither when it shows on screen nor under the pointer: the
 * page and its requests to the API come only on a click. While the page is on its way, `LinkPendingHint` shows it
 *
 * @param {LinkPropsType} props
 *
 * @returns {React.JSX.Element}
 */
export function Link({ children, ...props }: Readonly<LinkPropsType>): React.JSX.Element {
  return (
    <navigation.Link {...props} prefetch={false}>
      {children}
      <LinkPendingHint />
    </navigation.Link>
  );
}
