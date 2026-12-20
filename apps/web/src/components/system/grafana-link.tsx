import { Anchor } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import { isPhone } from '@/server/device';
import { webEnv } from '@/server/env';

/**
 * Props of the link
 */
interface IGrafanaLinkProps {
  /**
   * Dashboard by its uid
   *
   * @var {string}
   */
  readonly dashboard: string;
}

/**
 * A link to a dashboard of Grafana in a new tab. Nothing on a phone: Grafana listens on the loopback of the Mac
 *
 * @param {IGrafanaLinkProps} props
 *
 * @returns {Promise<React.JSX.Element | null>}
 */
export async function GrafanaLink({ dashboard }: Readonly<IGrafanaLinkProps>): Promise<React.JSX.Element | null> {
  if (await isPhone()) {
    return null;
  }

  const t = await getTranslations('system');

  return (
    <Anchor href={`http://localhost:${webEnv.GRAFANA_PORT}/d/${dashboard}`} target="_blank" rel="noreferrer" size="sm">
      {t('grafana')}
    </Anchor>
  );
}
