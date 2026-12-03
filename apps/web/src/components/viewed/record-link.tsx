'use client';

import { Anchor } from '@mantine/core';

import { Link } from '@/i18n/navigation';

import { viewedLinkStyle } from './viewed-link-style.helper';

/**
 * Props of the link of a record
 */
interface IRecordLinkProps {
  /**
   * Address without the language
   *
   * @var {string}
   */
  readonly href: string;

  /**
   * The owner opened the record
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;

  /**
   * Text of the link
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * Link of a row of a list to the page of its record; the page itself marks the record as opened
 *
 * @param {IRecordLinkProps} props
 *
 * @returns {React.JSX.Element}
 */
export function RecordLink({ href, isViewed, children }: Readonly<IRecordLinkProps>): React.JSX.Element {
  return (
    <Anchor component={Link} href={href} {...viewedLinkStyle(isViewed)}>
      {children}
    </Anchor>
  );
}
