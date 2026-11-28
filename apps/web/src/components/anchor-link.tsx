'use client';

import { Anchor, type AnchorProps } from '@mantine/core';

import { Link } from '@/i18n/navigation';

/**
 * Props of a text link inside the web UI
 */
interface IAnchorLinkProps extends AnchorProps {
  /**
   * Address without the language — the current one is added
   *
   * @var {string}
   */
  readonly href: string;

  /**
   * Text of the link
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * Mantine anchor rendered as a language-aware link, for server components — as `ButtonLink`, it is a client
 * component because a component cannot be handed to a client one as a prop
 *
 * @param {IAnchorLinkProps} props
 *
 * @returns {React.JSX.Element}
 */
export function AnchorLink({ href, children, ...props }: Readonly<IAnchorLinkProps>): React.JSX.Element {
  return (
    <Anchor component={Link} href={href} {...props}>
      {children}
    </Anchor>
  );
}
