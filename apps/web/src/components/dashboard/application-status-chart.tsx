'use client';

import { BarsList } from '@mantine/charts';
import { Stack, Text } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { ApplicationStatusEnum, type IDashboardApplicationStatuses } from '@job-agent/shared';

/**
 * Colour of the bar of each status: a refusal red, an interview and an offer bright, a receipt and a withdrawal grey
 *
 * @type {Readonly<Record<ApplicationStatusEnum, string>>}
 */
const STATUS_COLORS: Readonly<Record<ApplicationStatusEnum, string>> = {
  [ApplicationStatusEnum.APPLIED]: 'blue.6',
  [ApplicationStatusEnum.RESPONDED]: 'gray.6',
  [ApplicationStatusEnum.INTERVIEW]: 'grape.6',
  [ApplicationStatusEnum.OFFER]: 'green.6',
  [ApplicationStatusEnum.REJECTED]: 'red.6',
  [ApplicationStatusEnum.WITHDRAWN]: 'gray.6'
};

/**
 * Colour of the bar of the silent applications
 *
 * @type {string}
 */
const SILENT_COLOR = 'orange.6';

/**
 * A status with no application: a line of a pixel keeps its place, its name stands after it on one line, in the colour of
 * the text — the bar gives it no background
 *
 * @type {React.CSSProperties}
 */
const EMPTY_BAR_STYLE: React.CSSProperties = {
  width: 1,
  minWidth: 1,
  overflow: 'visible',
  whiteSpace: 'nowrap',
  textIndent: 'var(--mantine-spacing-sm)',
  color: 'var(--mantine-color-text)'
};

/**
 * Props of the chart of the statuses
 */
interface IApplicationStatusChartProps {
  /**
   * Every application by status
   *
   * @var {IDashboardApplicationStatuses}
   */
  readonly statuses: IDashboardApplicationStatuses;
}

/**
 * Every application by its current status as a bar of its own colour — `applied` and `responded` named as what they
 * are: no answer yet and an automatic receipt —, the silent ones in a bar of their own, and the share the companies
 * answered. A client component: the chart draws in the browser
 *
 * @param {IApplicationStatusChartProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplicationStatusChart({ statuses }: Readonly<IApplicationStatusChartProps>): React.JSX.Element {
  const t = useTranslations('home');
  const tStatus = useTranslations('enums.applicationStatus');

  if (statuses.total === 0) {
    return (
      <Text c="dimmed" size="sm">
        {t('statusesEmpty')}
      </Text>
    );
  }

  const statusName = (status: ApplicationStatusEnum): string => {
    if (status === ApplicationStatusEnum.RESPONDED) {
      return t('autoReplyStatus');
    }

    return status === ApplicationStatusEnum.APPLIED ? t('unansweredStatus') : tStatus(status);
  };
  const counts = new Map(statuses.statuses.map(row => [row.status, row.count]));
  const data = [
    ...Object.values(ApplicationStatusEnum).map(status => ({
      name: statusName(status),
      value: counts.get(status) ?? 0,
      color: STATUS_COLORS[status]
    })),
    { name: t('silentStatus'), value: statuses.silent, color: SILENT_COLOR }
  ];

  return (
    <Stack gap="xs">
      <BarsList
        data={data}
        autoContrast
        barsLabel={t('statusLabel')}
        valueLabel={t('applications')}
        styles={{ barLabel: { whiteSpace: 'nowrap' } }}
        getBarProps={bar => (bar.value === 0 ? { style: EMPTY_BAR_STYLE } : {})}
      />
      <Text size="sm" c="dimmed">
        {t('responseRate', { answered: statuses.answered, total: statuses.total, rate: statuses.answered / statuses.total })}
      </Text>
    </Stack>
  );
}
