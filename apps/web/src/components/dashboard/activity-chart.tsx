'use client';

import { AreaChart } from '@mantine/charts';
import { useFormatter, useTranslations } from 'next-intl';

import { DashboardBucketEnum, type IDashboardActivityPoint } from '@job-agent/shared';

/**
 * Props of the activity chart
 */
interface IActivityChartProps {
  /**
   * Steps of the period
   *
   * @var {IDashboardActivityPoint[]}
   */
  readonly activity: readonly IDashboardActivityPoint[];

  /**
   * Step: an hour or a day
   *
   * @var {DashboardBucketEnum}
   */
  readonly bucket: DashboardBucketEnum;
}

/**
 * The applications sent and the answers of the companies step by step, the new vacancies on an axis of their own — they
 * count in hundreds. A client component: the chart draws in the browser
 *
 * @param {IActivityChartProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ActivityChart({ activity, bucket }: Readonly<IActivityChartProps>): React.JSX.Element {
  const t = useTranslations('home');
  const format = useFormatter();
  const data = activity.map(point => {
    const [day = '', hour = ''] = point.at.split('T');
    const [year, month, date] = day.split('-').map(part => +part);
    const at = new Date(year ?? 0, (month ?? 1) - 1, date ?? 1, bucket === DashboardBucketEnum.HOUR ? +hour.slice(0, 2) : 0);

    return {
      ...point,
      label:
        bucket === DashboardBucketEnum.HOUR
          ? format.dateTime(at, { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
          : format.dateTime(at, { day: 'numeric', month: 'short' })
    };
  });

  return (
    <AreaChart
      h={280}
      data={data}
      dataKey="label"
      curveType="monotone"
      withLegend
      withRightYAxis
      withDots={false}
      series={[
        { name: 'applications', label: t('series.applications'), color: 'indigo.6' },
        { name: 'answers', label: t('series.answers'), color: 'teal.6' },
        { name: 'vacancies', label: t('series.vacancies'), color: 'gray.5', yAxisId: 'right' }
      ]}
    />
  );
}
