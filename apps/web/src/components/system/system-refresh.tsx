'use client';

import { useEffect } from 'react';

import { useGappedRefresh } from '@/live-updates/use-gapped-refresh';

/**
 * How often the page is read again — 30 seconds
 *
 * @type {number}
 */
const REFRESH_INTERVAL_MS = 30_000;

/**
 * Reads the page again while it is open: its numbers come from Redis, Prometheus and the machine, which tell the
 * stream of data changes nothing. A hidden tab asks for nothing and is read once when it is shown. Renders nothing
 *
 * @returns {null}
 */
export function SystemRefresh(): null {
  const refresh = useGappedRefresh();

  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [refresh]);

  return null;
}
