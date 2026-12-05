'use client';

import { useEffect, useRef } from 'react';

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
 * a record already marked is not sent again, and a repeated effect (strict mode of React) sends nothing twice
 *
 * @param {IMarkViewedProps} props
 *
 * @returns {null}
 */
export function MarkViewed({ kind, recordKey, isViewed }: Readonly<IMarkViewedProps>): null {
  const sent = useRef<string | null>(null);

  useEffect(() => {
    const record = `${kind}:${recordKey}`;

    if (!isViewed && sent.current !== record) {
      sent.current = record;
      markViewedAction(kind, recordKey).catch(() => undefined);
    }
  }, [kind, recordKey, isViewed]);

  return null;
}
