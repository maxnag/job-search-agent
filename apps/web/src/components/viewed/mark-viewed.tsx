'use client';

import { useEffect } from 'react';

import type { ViewedKindEnum } from '@job-agent/shared';

import { markViewedAction } from '@/app/[locale]/actions';

/**
 * Props of the mark of an opened page
 */
interface IMarkViewedProps {
  /**
   * Kind of the record
   *
   * @var {ViewedKindEnum}
   */
  readonly kind: ViewedKindEnum;

  /**
   * Id of the record as text; for a company — its key
   *
   * @var {string}
   */
  readonly recordKey: string;

  /**
   * The owner opened the record before
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;
}

/**
 * Marks the record of the page as opened once the browser shows it — a page Next only loads ahead marks nothing,
 * and a record already marked is not sent again
 *
 * @param {IMarkViewedProps} props
 *
 * @returns {null}
 */
export function MarkViewed({ kind, recordKey, isViewed }: Readonly<IMarkViewedProps>): null {
  useEffect(() => {
    if (!isViewed) {
      markViewedAction(kind, recordKey).catch(() => undefined);
    }
  }, [kind, recordKey, isViewed]);

  return null;
}
