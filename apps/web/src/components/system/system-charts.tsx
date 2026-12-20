'use client';

import { LineChart, type LineChartProps } from '@mantine/charts';
import { SimpleGrid, Stack, Text } from '@mantine/core';
import { useFormatter, useTranslations } from 'next-intl';

import { QUEUE_NAMES, QueueNameEnum, SystemChartPeriodEnum } from '@job-agent/shared';

import type { SystemChartsType } from '@/server/schemas/system-charts.schema';

/**
 * Bytes in a megabyte as the memory of a process is counted
 *
 * @type {number}
 */
const MEGABYTE = 2 ** 20;

/**
 * Colour of each queue
 *
 * @type {Readonly<Record<QueueNameEnum, string>>}
 */
const QUEUE_COLORS: Readonly<Record<QueueNameEnum, string>> = {
  [QueueNameEnum.SEARCH]: 'indigo.6',
  [QueueNameEnum.EMAIL]: 'orange.6',
  [QueueNameEnum.EXTRACT]: 'teal.6',
  [QueueNameEnum.NOTIFY]: 'grape.6'
};

/**
 * Periods whose points need the day beside the time
 *
 * @type {ReadonlySet<SystemChartPeriodEnum>}
 */
const PERIODS_WITH_DAY: ReadonlySet<SystemChartPeriodEnum> = new Set([SystemChartPeriodEnum.DAY, SystemChartPeriodEnum.WEEK]);

/**
 * What every chart of the page has in common; a moment with nothing measured is a gap, never a straight line over it
 *
 * @type {Pick<LineChartProps, 'h' | 'dataKey' | 'withDots' | 'withLegend' | 'connectNulls' | 'curveType'>}
 */
const CHART: Pick<LineChartProps, 'h' | 'dataKey' | 'withDots' | 'withLegend' | 'connectNulls' | 'curveType'> = {
  h: 220,
  dataKey: 'label',
  withDots: false,
  withLegend: true,
  connectNulls: false,
  curveType: 'linear'
};

/**
 * Props of the charts
 */
interface ISystemChartsProps {
  /**
   * Moments, the latest last
   *
   * @var {SystemChartsType['points']}
   */
  readonly points: SystemChartsType['points'];

  /**
   * Period shown
   *
   * @var {SystemChartPeriodEnum}
   */
  readonly period: SystemChartPeriodEnum;
}

/**
 * The load of the machines, the memory of the processes and the ready jobs of the queues. A client component: the
 * charts draw in the browser
 *
 * @param {ISystemChartsProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SystemCharts({ points, period }: Readonly<ISystemChartsProps>): React.JSX.Element {
  const t = useTranslations('system');
  const format = useFormatter();
  const data = points.map(({ at, queues, ...point }) => ({
    ...point,
    ...queues,
    label: format.dateTime(new Date(at), {
      ...(PERIODS_WITH_DAY.has(period) ? { weekday: 'short' } : {}),
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    })
  }));
  const charts = [
    {
      title: t('loadTitle'),
      chart: (
        <LineChart
          {...CHART}
          data={data}
          series={[
            { name: 'macCPU', label: t('series.mac_cpu'), color: 'indigo.6' },
            { name: 'macMemory', label: t('series.mac_memory'), color: 'teal.6' },
            { name: 'dockerMemory', label: t('series.docker_memory'), color: 'orange.6' }
          ]}
          yAxisProps={{ domain: [0, 1] }}
          valueFormatter={value => format.number(value, { style: 'percent' })}
        />
      )
    },
    {
      title: t('processTitle'),
      chart: (
        <LineChart
          {...CHART}
          data={data}
          series={[
            { name: 'apiMemory', label: t('series.api_memory'), color: 'indigo.6' },
            { name: 'webMemory', label: t('series.web_memory'), color: 'teal.6' }
          ]}
          yAxisProps={{ width: 70 }}
          valueFormatter={value => format.number(value / MEGABYTE, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 })}
        />
      )
    },
    {
      title: t('readyTitle'),
      chart: (
        <LineChart
          {...CHART}
          data={data}
          series={QUEUE_NAMES.map(name => ({ name, label: t(`queueNames.${name}`), color: QUEUE_COLORS[name] }))}
          yAxisProps={{ allowDecimals: false }}
        />
      )
    }
  ];

  return (
    <SimpleGrid cols={{ base: 1, lg: 3 }}>
      {charts.map(({ title, chart }) => (
        <Stack key={title} gap="xs">
          <Text size="sm" fw={500}>
            {title}
          </Text>
          {chart}
        </Stack>
      ))}
    </SimpleGrid>
  );
}
