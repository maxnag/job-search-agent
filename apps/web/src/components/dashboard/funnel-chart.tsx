'use client';

import { SankeyChart } from '@mantine/charts';
import { Text } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { DashboardFunnelNodeEnum, type IDashboardFunnelLink } from '@job-agent/shared';

/**
 * Colour of a node: the way to an offer in green, the ends that close it in red, the rest grey
 *
 * @type {Readonly<Partial<Record<DashboardFunnelNodeEnum, string>>>}
 */
const NODE_COLORS: Readonly<Partial<Record<DashboardFunnelNodeEnum, string>>> = {
  [DashboardFunnelNodeEnum.FOUND]: 'blue.6',
  [DashboardFunnelNodeEnum.MATCHED]: 'teal.6',
  [DashboardFunnelNodeEnum.INTERESTED]: 'teal.4',
  [DashboardFunnelNodeEnum.APPLIED]: 'indigo.6',
  [DashboardFunnelNodeEnum.ANSWERED]: 'cyan.6',
  [DashboardFunnelNodeEnum.INTERVIEW]: 'grape.6',
  [DashboardFunnelNodeEnum.OFFER]: 'green.7',
  [DashboardFunnelNodeEnum.REJECTED]: 'red.6',
  [DashboardFunnelNodeEnum.SCREENED_OUT]: 'gray.5',
  [DashboardFunnelNodeEnum.SKIPPED]: 'gray.5',
  [DashboardFunnelNodeEnum.CLOSED]: 'orange.6',
  [DashboardFunnelNodeEnum.AUTO_REPLY]: 'gray.5',
  [DashboardFunnelNodeEnum.NO_FIT]: 'gray.5'
};

/**
 * Props of the funnel
 */
interface IFunnelChartProps {
  /**
   * Flows of the funnel
   *
   * @var {IDashboardFunnelLink[]}
   */
  readonly links: readonly IDashboardFunnelLink[];
}

/**
 * The way of the vacancies found in the period: the verdict, the owner's choice, the application and its answers. A
 * client component: the chart draws in the browser
 *
 * @param {IFunnelChartProps} props
 *
 * @returns {React.JSX.Element}
 */
export function FunnelChart({ links }: Readonly<IFunnelChartProps>): React.JSX.Element {
  const t = useTranslations('home');

  if (links.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        {t('funnelEmpty')}
      </Text>
    );
  }

  const nodes = Object.values(DashboardFunnelNodeEnum).filter(node => links.some(link => link.source === node || link.target === node));
  const data = {
    nodes: nodes.map(node => ({ name: t(`funnelNodes.${node}`), color: NODE_COLORS[node] ?? 'gray.4' })),
    links: links.map(link => ({ source: nodes.indexOf(link.source), target: nodes.indexOf(link.target), value: link.value }))
  };

  return <SankeyChart data={data} height={360} nodePadding={24} linkOpacity={0.25} />;
}
