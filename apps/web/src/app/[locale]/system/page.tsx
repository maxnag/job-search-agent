import '@mantine/charts/styles.css';
import { Alert, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { type SystemChartPeriodEnum, SystemServiceStateEnum, UIStatePageEnum } from '@job-agent/shared';

import { Section } from '@/components/section';
import { ChartPeriodSwitch } from '@/components/system/chart-period-switch';
import { GrafanaLink } from '@/components/system/grafana-link';
import { MachineUsage } from '@/components/system/machine-usage';
import { QueueTable } from '@/components/system/queue-table';
import { ServiceList } from '@/components/system/service-list';
import { SlowQueryTable } from '@/components/system/slow-query-table';
import { SpendSummary } from '@/components/system/spend-summary';
import { SystemCharts } from '@/components/system/system-charts';
import { SystemRefresh } from '@/components/system/system-refresh';
import { systemAPI } from '@/server/api/system.a-p-i';
import { parseChartPeriod } from '@/system/system-search.helper';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { listUIState } from '@/ui-state/ui-state.server';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.system');

  return { title: t('title') };
}

/**
 * Props of the state
 */
interface ISystemViewProps {
  /**
   * The charts, shown before the slow queries
   *
   * @var {React.ReactNode}
   */
  readonly charts: React.ReactNode;
}

/**
 * The state now: the services, the queues, the spend on the LLM, the machines, then the charts given and the slow
 * queries, when there are any. A part that could not be read says so in its place
 *
 * @param {ISystemViewProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function SystemView({ charts }: Readonly<ISystemViewProps>): Promise<React.JSX.Element> {
  const [t, system] = await Promise.all([getTranslations('system'), systemAPI.get()]);

  if (system === undefined) {
    return <Alert color="red">{t('apiDown')}</Alert>;
  }

  return (
    <Stack gap="md">
      <Section title={t('servicesTitle')}>
        <ServiceList system={system} />
      </Section>
      <Section title={t('queuesTitle')} aside={<GrafanaLink dashboard="metrics-queues" />}>
        {system.queues === null ? <Text c="red">{t('queuesDown')}</Text> : <QueueTable queues={system.queues} />}
      </Section>
      <Section title={t('spendTitle')} aside={<GrafanaLink dashboard="metrics-pipeline" />}>
        {system.llmSpend === null ? <Text c="red">{t('spendDown')}</Text> : <SpendSummary spend={system.llmSpend} />}
      </Section>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Section title={t('macTitle')} hint={t('macHint')} aside={<GrafanaLink dashboard="metrics-system" />}>
          <MachineUsage machine={system.mac} />
        </Section>
        <Section title={t('dockerTitle')} hint={t('dockerHint')} aside={<GrafanaLink dashboard="metrics-docker" />}>
          {system.docker === null ? <Text c="dimmed">{t('dockerUnknown')}</Text> : <MachineUsage machine={system.docker} />}
        </Section>
      </SimpleGrid>
      {charts}
      {system.slowQueries?.queries.length === 0 ? null : (
        <Section title={t('slowQueriesTitle')} aside={<GrafanaLink dashboard="metrics-postgresql" />}>
          {system.slowQueries === null ? (
            <Text c="dimmed">{t('slowQueriesUnknown')}</Text>
          ) : (
            <SlowQueryTable slowQueries={system.slowQueries} />
          )}
        </Section>
      )}
    </Stack>
  );
}

/**
 * Props of the charts
 */
interface IChartsViewProps {
  /**
   * Period
   *
   * @var {SystemChartPeriodEnum}
   */
  readonly period: SystemChartPeriodEnum;
}

/**
 * The charts of the period, or why there are none
 *
 * @param {IChartsViewProps} props
 *
 * @returns {Promise<React.JSX.Element | null>}
 */
async function ChartsView({ period }: Readonly<IChartsViewProps>): Promise<React.JSX.Element | null> {
  const [t, charts] = await Promise.all([getTranslations('system'), systemAPI.charts(period)]);

  if (charts === undefined) {
    return null;
  }

  return (
    <Section title={t('chartsTitle')} aside={<ChartPeriodSwitch period={period} />}>
      {charts.state === SystemServiceStateEnum.UP ? (
        <SystemCharts points={charts.points} period={period} />
      ) : (
        <Text c="dimmed">{t(charts.state === SystemServiceStateEnum.OFF ? 'chartsOff' : 'chartsDown')}</Text>
      )}
    </Section>
  );
}

/**
 * The page "System": whether everything runs, whether the queues move, what the LLM costs and how much room is left.
 * The charts stream in apart, inside the state — a slow Prometheus does not hold the rest
 *
 * @param {PageProps<'/[locale]/system'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function SystemPage({ searchParams }: Readonly<PageProps<'/[locale]/system'>>): Promise<React.JSX.Element> {
  const { query, remembered } = await listUIState(UIStatePageEnum.SYSTEM, await searchParams);
  const period = parseChartPeriod(query);
  const t = await getTranslations('pages.system');

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <SystemRefresh />
      <Title order={2}>{t('title')}</Title>
      <Suspense fallback={<Skeleton h={480} radius="md" />}>
        <SystemView
          charts={
            <Suspense key={period} fallback={<Skeleton h={300} radius="md" />}>
              <ChartsView period={period} />
            </Suspense>
          }
        />
      </Suspense>
    </Stack>
  );
}
