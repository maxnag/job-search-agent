'use client';

import { BarChart } from '@mantine/charts';
import { useFormatter, useTranslations } from 'next-intl';

import type { SystemType } from '@/server/schemas/system.schema';

import { USD_FORMAT } from './usd-format.constants';

/**
 * Props of the chart
 */
interface ISpendChartProps {
  /**
   * Days, the latest last
   *
   * @var {NonNullable<SystemType['llmSpend']>['days']}
   */
  readonly days: NonNullable<SystemType['llmSpend']>['days'];
}

/**
 * The spend on the LLM day by day. A client component: the chart draws in the browser
 *
 * @param {ISpendChartProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SpendChart({ days }: Readonly<ISpendChartProps>): React.JSX.Element {
  const t = useTranslations('system');
  const format = useFormatter();
  const data = days.map(({ day, costUSD }) => {
    const [year = 0, month = 1, date = 1] = day.split('-').map(part => +part);

    return { label: format.dateTime(new Date(year, month - 1, date), { day: 'numeric', month: 'short' }), costUSD };
  });

  return (
    <BarChart
      h={200}
      data={data}
      dataKey="label"
      series={[{ name: 'costUSD', label: t('spend.chart'), color: 'indigo.6' }]}
      valueFormatter={value => format.number(value, USD_FORMAT)}
      yAxisProps={{ width: 70 }}
    />
  );
}
