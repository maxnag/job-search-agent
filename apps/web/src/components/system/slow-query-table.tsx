import { Code, Spoiler, Stack, Table, TableScrollContainer, TableTbody, TableTd, TableTh, TableThead, TableTr, Text } from '@mantine/core';
import { getFormatter, getTranslations } from 'next-intl/server';

import type { SystemType } from '@/server/schemas/system.schema';

/**
 * Average duration from which a query is marked as slow — 100 ms
 *
 * @type {number}
 */
const SLOW_MEAN_MS = 100;

/**
 * Height of a folded text in pixels — two lines
 *
 * @type {number}
 */
const FOLDED_HEIGHT = 44;

/**
 * Width below which the table scrolls sideways
 *
 * @type {number}
 */
const MIN_WIDTH = 760;

/**
 * Props of the table
 */
interface ISlowQueryTableProps {
  /**
   * The slowest queries and since when they are counted
   *
   * @var {NonNullable<SystemType['slowQueries']>}
   */
  readonly slowQueries: NonNullable<SystemType['slowQueries']>;
}

/**
 * The queries of Postgres that take the longest on average, the slow ones marked; a long text unfolds on a click
 *
 * @param {ISlowQueryTableProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function SlowQueryTable({ slowQueries }: Readonly<ISlowQueryTableProps>): Promise<React.JSX.Element> {
  const [t, format] = await Promise.all([getTranslations('system'), getFormatter()]);
  const milliseconds = (value: number): string => format.number(value, { style: 'unit', unit: 'millisecond', maximumFractionDigits: 1 });

  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">
        {t('slowQueriesSince', { since: format.dateTime(slowQueries.since, 'dateTime') })}
      </Text>
      <TableScrollContainer minWidth={MIN_WIDTH}>
        <Table verticalSpacing="xs">
          <TableThead>
            <TableTr>
              <TableTh>{t('slowQueryColumns.query')}</TableTh>
              <TableTh ta="right">{t('slowQueryColumns.mean')}</TableTh>
              <TableTh ta="right">{t('slowQueryColumns.max')}</TableTh>
              <TableTh ta="right">{t('slowQueryColumns.calls')}</TableTh>
              <TableTh ta="right">{t('slowQueryColumns.total')}</TableTh>
            </TableTr>
          </TableThead>
          <TableTbody>
            {slowQueries.queries.map(({ query, meanMs, maxMs, calls, totalMs }) => (
              <TableTr key={query}>
                <TableTd>
                  <Spoiler maxHeight={FOLDED_HEIGHT} showLabel={t('showQuery')} hideLabel={t('hideQuery')} fz="xs">
                    <Code style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{query}</Code>
                  </Spoiler>
                </TableTd>
                <TableTd ta="right" {...(meanMs >= SLOW_MEAN_MS ? { c: 'red', fw: 700 } : {})}>
                  {milliseconds(meanMs)}
                </TableTd>
                <TableTd ta="right">{milliseconds(maxMs)}</TableTd>
                <TableTd ta="right">{format.number(calls)}</TableTd>
                <TableTd ta="right">{milliseconds(totalMs)}</TableTd>
              </TableTr>
            ))}
          </TableTbody>
        </Table>
      </TableScrollContainer>
    </Stack>
  );
}
