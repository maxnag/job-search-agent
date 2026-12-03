'use client';

import { Anchor, Group } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';

import type { ViewedKindEnum } from '@job-agent/shared';

import { markViewedAction } from '@/app/[locale]/actions';

import { viewedLinkStyle } from './viewed-link-style.helper';

/**
 * Number of the middle button of a mouse in a browser event
 *
 * @type {number}
 */
const MIDDLE_BUTTON = 1;

/**
 * Props of the link of a record opened in a tab of its own
 */
interface IExternalRecordLinkProps {
  /**
   * Address
   *
   * @var {string}
   */
  readonly href: string;

  /**
   * Kind of the record
   *
   * @var {ViewedKindEnum}
   */
  readonly kind: ViewedKindEnum;

  /**
   * Id of the record as text
   *
   * @var {string}
   */
  readonly recordKey: string;

  /**
   * The owner opened the record
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;

  /**
   * Size of the text
   *
   * @var {string}
   */
  readonly size?: string;

  /**
   * Text of the link
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * Link of a row of a list that leads outside the pages of the web — a site, a board, a PDF. No page of ours opens, so
 * the press itself marks the record as opened
 *
 * @param {IExternalRecordLinkProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ExternalRecordLink({
  href,
  kind,
  recordKey,
  isViewed,
  size,
  children
}: Readonly<IExternalRecordLinkProps>): React.JSX.Element {
  /**
   * Mark the record, the link opens whatever comes of it
   *
   * @returns {void}
   */
  function mark(): void {
    if (!isViewed) {
      markViewedAction(kind, recordKey).catch(() => undefined);
    }
  }

  return (
    <Anchor
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      size={size}
      {...viewedLinkStyle(isViewed)}
      onClick={mark}
      onAuxClick={event => {
        if (event.button === MIDDLE_BUTTON) {
          mark();
        }
      }}>
      <Group gap={4} component="span" wrap="nowrap">
        {children} <IconExternalLink size={14} />
      </Group>
    </Anchor>
  );
}
