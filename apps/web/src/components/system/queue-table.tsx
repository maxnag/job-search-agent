import { Table, TableScrollContainer, TableTbody, TableTd, TableTh, TableThead, TableTr } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import { formatUptime } from '@/components/uptime.helper';
import type { SystemType } from '@/server/schemas/system.schema';

/**
 * Milliseconds in a second
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * Width below which the table scrolls sideways
 *
 * @type {number}
 */
const MIN_WIDTH = 560;

/**
 * Props of the table of queues
 */
interface IQueueTableProps {
  /**
   * Queues in pipeline order
   *
   * @var {NonNullable<SystemType['queues']>}
   */
  readonly queues: NonNullable<SystemType['queues']>;
}

/**
 * The jobs of every queue by state and the wait of the oldest ready one
 *
 * @param {IQueueTableProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function QueueTable({ queues }: Readonly<IQueueTableProps>): Promise<React.JSX.Element> {
  const t = await getTranslations('system');

  return (
    <TableScrollContainer minWidth={MIN_WIDTH}>
      <Table>
        <TableThead>
          <TableTr>
            <TableTh>{t('queueColumns.queue')}</TableTh>
            <TableTh ta="right">{t('queueColumns.ready')}</TableTh>
            <TableTh ta="right">{t('queueColumns.active')}</TableTh>
            <TableTh ta="right">{t('queueColumns.oldest')}</TableTh>
            <TableTh ta="right">{t('queueColumns.delayed')}</TableTh>
            <TableTh ta="right">{t('queueColumns.failed')}</TableTh>
          </TableTr>
        </TableThead>
        <TableTbody>
          {queues.map(queue => (
            <TableTr key={queue.queue}>
              <TableTd>{t(`queueNames.${queue.queue}`)}</TableTd>
              <TableTd ta="right">{queue.ready}</TableTd>
              <TableTd ta="right">{queue.active}</TableTd>
              <TableTd ta="right">{queue.ready === 0 ? '—' : formatUptime(Math.floor(queue.oldestReadyMs / SECOND_MS))}</TableTd>
              <TableTd ta="right">{queue.delayed}</TableTd>
              <TableTd ta="right">{queue.failed}</TableTd>
            </TableTr>
          ))}
        </TableTbody>
      </Table>
    </TableScrollContainer>
  );
}
