'use client';

import { SegmentedControl } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { SystemChartPeriodEnum, UIStatePageEnum } from '@job-agent/shared';

import { toChartPeriodQuery } from '@/system/system-search.helper';
import { useListAddress } from '@/ui-state/use-list-address';

/**
 * Props of the switch
 */
interface IChartPeriodSwitchProps {
  /**
   * Period shown
   *
   * @var {SystemChartPeriodEnum}
   */
  readonly period: SystemChartPeriodEnum;
}

/**
 * The period of the charts. A choice changes the address and is remembered, as the filters of a list
 *
 * @param {IChartPeriodSwitchProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ChartPeriodSwitch({ period }: Readonly<IChartPeriodSwitchProps>): React.JSX.Element {
  const t = useTranslations('system');
  const { isPending, open } = useListAddress(UIStatePageEnum.SYSTEM);

  return (
    <SegmentedControl
      value={period}
      disabled={isPending}
      aria-label={t('periodLabel')}
      data={Object.values(SystemChartPeriodEnum).map(value => ({ value, label: t(`periods.${value}`) }))}
      onChange={value => open(toChartPeriodQuery(value))}
    />
  );
}
