import { Badge } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import { APIStatusLive } from '@/components/a-p-i-status-live';
import { APIHealthStatusEnum } from '@/server/a-p-i-health-status.enum';
import { healthAPI } from '@/server/api/health.a-p-i';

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
 * the finished badge, turned to "down" at once when the stream of data changes is lost
 *
 * @param {IAPIStatusProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function APIStatus({ compact = false }: Readonly<IAPIStatusProps>): Promise<React.JSX.Element> {
  const [status, t] = await Promise.all([healthAPI.status(), getTranslations('apiStatus')]);

  return (
    <APIStatusLive compact={compact}>
      <Badge color={COLORS[status]} variant="light" title={t(LABELS[status])}>
        {compact ? t('short') : t(LABELS[status])}
      </Badge>
    </APIStatusLive>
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
