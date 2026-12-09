'use client';

import { Portal, Progress } from '@mantine/core';
import { useLinkStatus } from 'next/link';
import { useEffect, useState } from 'react';

/**
 * Pause before the hint shows — a quick navigation ends before it, so nothing blinks
 *
 * @type {number}
 */
const HINT_DELAY_MS = 100;

/**
 * Height of the strip at the top of the window
 *
 * @type {number}
 */
const HINT_HEIGHT_PX = 3;

/**
 * A strip at the top of the window while the page of the clicked link is on its way — no page is prefetched, so a slow
 * network or an old device would otherwise show nothing after a click. Rendered in a portal: no ancestor moves it and
 * the layout never shifts. Lives inside a `Link`, where `useLinkStatus` knows its navigation
 *
 * @returns {React.JSX.Element | null}
 */
export function LinkPendingHint(): React.JSX.Element | null {
  const { pending } = useLinkStatus();
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (!pending) {
      return undefined;
    }

    const timer = setTimeout(() => setLate(true), HINT_DELAY_MS);

    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [pending]);

  if (!pending || !late) {
    return null;
  }

  return (
    <Portal>
      <Progress
        value={100}
        animated
        size={HINT_HEIGHT_PX}
        radius={0}
        aria-hidden
        style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 'var(--mantine-z-index-max)' }}
      />
    </Portal>
  );
}
