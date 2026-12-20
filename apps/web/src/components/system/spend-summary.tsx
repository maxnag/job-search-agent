import {
  Alert,
  SimpleGrid,
  Stack,
  Table,
  TableScrollContainer,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  Text
} from '@mantine/core';
import { getFormatter, getTranslations } from 'next-intl/server';

import { StatTile } from '@/components/dashboard/stat-tile';
import type { SystemType } from '@/server/schemas/system.schema';

import { SpendChart } from './spend-chart';
import { USD_FORMAT } from './usd-format.constants';

/**
 * Width below which the table scrolls sideways
 *
 * @type {number}
 */
const MIN_WIDTH = 640;

/**
 * Periods of the tiles
 *
 * @type {readonly ['today', 'week', 'month']}
 */
const PERIODS = ['today', 'week', 'month'] as const;

/**
 * Props of the spend
 */
interface ISpendSummaryProps {
  /**
   * Spend on the LLM
   *
   * @var {NonNullable<SystemType['llmSpend']>}
   */
  readonly spend: NonNullable<SystemType['llmSpend']>;
}

/**
 * What the LLM cost today, in 7 and in 30 days, day by day and by step. Calls without a price are named: the sum is not
 * the whole one then
 *
 * @param {ISpendSummaryProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function SpendSummary({ spend }: Readonly<ISpendSummaryProps>): Promise<React.JSX.Element> {
  const [t, format] = await Promise.all([getTranslations('system'), getFormatter()]);

  if (spend.month.calls === 0) {
    return <Text c="dimmed">{t('spend.empty')}</Text>;
  }

  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        {PERIODS.map(period => {
          const { costUSD, calls, failedCalls } = spend[period];

          return (
            <StatTile
              key={period}
              label={t(`spend.${period}`)}
              value={costUSD}
              text={format.number(costUSD, USD_FORMAT)}
              note={failedCalls === 0 ? t('spend.calls', { calls }) : t('spend.failed', { calls, failed: failedCalls })}
            />
          );
        })}
      </SimpleGrid>
      {spend.month.unpricedCalls > 0 && <Alert color="yellow">{t('spend.unpriced', { count: spend.month.unpricedCalls })}</Alert>}
      <SpendChart days={spend.days} />
      <TableScrollContainer minWidth={MIN_WIDTH}>
        <Table>
          <TableThead>
            <TableTr>
              <TableTh>{t('stepColumns.step')}</TableTh>
              <TableTh>{t('stepColumns.model')}</TableTh>
              <TableTh ta="right">{t('stepColumns.calls')}</TableTh>
              <TableTh ta="right">{t('stepColumns.input')}</TableTh>
              <TableTh ta="right">{t('stepColumns.output')}</TableTh>
              <TableTh ta="right">{t('stepColumns.cost')}</TableTh>
            </TableTr>
          </TableThead>
          <TableTbody>
            {spend.steps.map(step => (
              <TableTr key={`${step.step}/${step.model}`}>
                <TableTd>{t(`steps.${step.step}`)}</TableTd>
                <TableTd>{step.model}</TableTd>
                <TableTd ta="right">{format.number(step.calls)}</TableTd>
                <TableTd ta="right">{format.number(step.inputTokens)}</TableTd>
                <TableTd ta="right">{format.number(step.outputTokens)}</TableTd>
                <TableTd ta="right">{step.unpricedCalls === step.calls ? '—' : format.number(step.costUSD, USD_FORMAT)}</TableTd>
              </TableTr>
            ))}
          </TableTbody>
        </Table>
      </TableScrollContainer>
    </Stack>
  );
}
