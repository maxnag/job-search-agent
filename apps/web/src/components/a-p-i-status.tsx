import { Badge } from '@mantine/core';
import { getFormatter, getTranslations } from 'next-intl/server';

import { APIStatusLive } from '@/components/a-p-i-status-live';
import { APIStatusTooltip } from '@/components/a-p-i-status-tooltip';
import { OutOfFundsBadges } from '@/components/out-of-funds-badges';
import { formatUptime } from '@/components/uptime.helper';
import { APIHealthStatusEnum } from '@/server/a-p-i-health-status.enum';
import { healthAPI } from '@/server/api/health.a-p-i';
import { WEB_VERSION } from '@/server/web-version';

/**
 * Colour of the badge for each state of the API
 *
 * @type {Readonly<Record<APIHealthStatusEnum, string>>}
 */
const COLORS: Readonly<Record<APIHealthStatusEnum, string>> = {
  [APIHealthStatusEnum.OK]: 'teal',
  [APIHealthStatusEnum.DEGRADED]: 'yellow',
  [APIHealthStatusEnum.DOWN]: 'red'
};

/**
 * Dictionary key of the badge text for each state of the API
 *
 * @type {Readonly<Record<APIHealthStatusEnum, 'ok' | 'degraded' | 'down'>>}
 */
const LABELS: Readonly<Record<APIHealthStatusEnum, 'ok' | 'degraded' | 'down'>> = {
  [APIHealthStatusEnum.OK]: 'ok',
  [APIHealthStatusEnum.DEGRADED]: 'degraded',
  [APIHealthStatusEnum.DOWN]: 'down'
};

/**
 * Props of the badge of the API state
 */
interface IAPIStatusProps {
  /**
   * Show only the word API, its color telling the state — the header of a phone has no room for more
   *
   * @var {boolean}
   */
  readonly compact?: boolean;
}

/**
 * Badge with the state of the API — an async server component: it awaits the API on the server, the browser gets
 * the finished badge, turned to "down" at once when the stream of data changes is lost. Its tooltip shows the
 * versions of the API and the UI and the uptime of the API; a compact badge puts the state there too. A red badge
 * follows for each paid API of the agent out of funds
 *
 * @param {IAPIStatusProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function APIStatus({ compact = false }: Readonly<IAPIStatusProps>): Promise<React.JSX.Element> {
  const [{ status, version, uptimeSeconds, outOfFunds, downParts }, t, tFunds, tServices, format] = await Promise.all([
    healthAPI.status(),
    getTranslations('apiStatus'),
    getTranslations('outOfFunds'),
    getTranslations('system.services'),
    getFormatter()
  ]);
  const badges = outOfFunds.map(entry => ({
    key: entry.provider,
    label: compact ? tFunds(`short.${entry.provider}`) : tFunds(`badge.${entry.provider}`),
    lines: [tFunds(`reasons.${entry.reason}`), tFunds('since', { since: format.dateTime(entry.since, 'dateTime') }), tFunds('hint')]
  }));
  const label = t(LABELS[status], { parts: format.list(downParts.map(part => tServices(part))) });
  const lines = [
    compact ? label : undefined,
    version === undefined ? undefined : t('apiVersion', { version }),
    t('uiVersion', { version: WEB_VERSION }),
    uptimeSeconds === undefined ? undefined : t('uptime', { uptime: formatUptime(uptimeSeconds) })
  ].filter(line => line !== undefined);

  return (
    <>
      <APIStatusLive compact={compact} webVersion={WEB_VERSION}>
        <APIStatusTooltip lines={lines}>
          <Badge color={COLORS[status]} variant="light">
            {compact ? t('short') : label}
          </Badge>
        </APIStatusTooltip>
      </APIStatusLive>
      <OutOfFundsBadges badges={badges} />
    </>
  );
}

/**
 * Badge shown while the state of the API is not known yet — the fallback of the Suspense boundary
 *
 * @param {IAPIStatusProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function APIStatusFallback({ compact = false }: Readonly<IAPIStatusProps>): Promise<React.JSX.Element> {
  const t = await getTranslations('apiStatus');

  return (
    <Badge color="gray" variant="light" title={t('checking')}>
      {compact ? t('short') : t('checking')}
    </Badge>
  );
}
