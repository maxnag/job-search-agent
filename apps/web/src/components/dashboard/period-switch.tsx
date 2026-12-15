'use client';

import { SegmentedControl } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { DASHBOARD_PERIODS, UIStatePageEnum } from '@job-agent/shared';

import { toDashboardQuery } from '@/dashboard/dashboard-search.helper';
import { useListAddress } from '@/ui-state/use-list-address';

/**
 * Props of the period switch
 */
interface IPeriodSwitchProps {
  /**
   * Days of the period shown
   *
   * @var {number}
   */
  readonly days: number;
}

/**
 * The period of the home page: today, 3, 7 or 30 days. A choice changes the address and is remembered, as the filters
 * of a list
 *
 * @param {IPeriodSwitchProps} props
 *
 * @returns {React.JSX.Element}
 */
export function PeriodSwitch({ days }: Readonly<IPeriodSwitchProps>): React.JSX.Element {
  const t = useTranslations('home');
  const { isPending, open } = useListAddress(UIStatePageEnum.HOME);

  return (
    <SegmentedControl
      value={String(days)}
      disabled={isPending}
      aria-label={t('periodLabel')}
      data={DASHBOARD_PERIODS.map(period => ({ value: String(period), label: t('period', { days: period }) }))}
      onChange={value => open(toDashboardQuery(+value))}
    />
  );
}
