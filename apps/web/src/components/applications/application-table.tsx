'use client';

import { Anchor, Badge, Group, Stack, Text } from '@mantine/core';
import { DataTable, type DataTableSortStatus } from 'mantine-datatable';
import { useFormatter, useNow, useTranslations } from 'next-intl';

import { ApplicationSortEnum, SortOrderEnum, VACANCY_PAGE_SIZES, VacancyStageEnum } from '@job-agent/shared';

import { toApplicationQuery } from '@/applications/application-search.helper';
import type { ApplicationSearchType } from '@/applications/application-search.schema';
import { dayStart, daysSince } from '@/applications/days-since.helper';
import { Link } from '@/i18n/navigation';
import type { ApplicationListType } from '@/server/schemas/application-list.schema';

import { RecordLink } from '../viewed/record-link';
import { ApplicationStatusBadge } from './application-status-badge';

/**
 * A row of the table
 */
type ApplicationRowType = ApplicationListType['applications'][number];

/**
 * Columns the table can be sorted by
 *
 * @type {ReadonlySet<string>}
 */
const SORTABLE: ReadonlySet<string> = new Set(Object.values(ApplicationSortEnum));

/**
 * Props of the table of applications
 */
interface IApplicationTableProps {
  /**
   * The page of the list
   *
   * @var {ApplicationListType}
   */
  readonly list: ApplicationListType;

  /**
   * Filters of the page shown now
   *
   * @var {ApplicationSearchType}
   */
  readonly search: ApplicationSearchType;

  /**
   * True while the next page is loading
   *
   * @var {boolean}
   */
  readonly fetching: boolean;

  /**
   * Open the list with its page, size or order changed
   *
   * @var {(changes: Partial<ApplicationSearchType>) => void}
   */
  readonly onChange: (changes: Partial<ApplicationSearchType>) => void;
}

/**
 * The page of applications as a table: the title opens the application, the company its page, a column header sorts,
 * the footer turns the pages — all of it in the address. «Days» counts the days since the current status
 *
 * @param {IApplicationTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplicationTable({ list, search, fetching, onChange }: Readonly<IApplicationTableProps>): React.JSX.Element {
  const t = useTranslations('applications.table');
  const tEnums = useTranslations('enums');
  const format = useFormatter();
  const now = useNow();
  const from = toApplicationQuery(search).toString();
  const back = from ? `?from=${encodeURIComponent(from)}` : '';
  const sortStatus: DataTableSortStatus<ApplicationRowType> = {
    columnAccessor: search.sort,
    direction: search.order === SortOrderEnum.ASC ? 'asc' : 'desc'
  };

  return (
    <DataTable<ApplicationRowType>
      withTableBorder
      borderRadius="sm"
      striped
      highlightOnHover
      minHeight={180}
      idAccessor="applicationId"
      records={[...list.applications]}
      fetching={fetching}
      noRecordsText={t('empty')}
      totalRecords={list.total}
      recordsPerPage={list.pageSize}
      page={list.page}
      onPageChange={page => onChange({ page })}
      recordsPerPageOptions={[...VACANCY_PAGE_SIZES]}
      onRecordsPerPageChange={pageSize => onChange({ pageSize })}
      recordsPerPageLabel={t('perPage')}
      paginationText={({ from: first, to, totalRecords }) => t('pagination', { from: first, to, total: totalRecords })}
      sortStatus={sortStatus}
      onSortStatusChange={status => {
        if (SORTABLE.has(String(status.columnAccessor))) {
          onChange({
            sort: status.columnAccessor as ApplicationSortEnum,
            order: status.direction === 'asc' ? SortOrderEnum.ASC : SortOrderEnum.DESC
          });
        }
      }}
      columns={[
        { accessor: ApplicationSortEnum.ID, title: t('id'), sortable: true, render: application => application.applicationId },
        {
          accessor: 'title',
          title: t('title'),
          render: application => (
            <Stack gap={2}>
              <RecordLink href={`/applications/${application.applicationId}${back}`} isViewed={application.isViewed}>
                {application.title}
              </RecordLink>
              {application.stage === VacancyStageEnum.CLOSED ? (
                <Badge variant="outline" color="gray" size="xs" tt="none" w="fit-content">
                  {t('closed')}
                </Badge>
              ) : null}
            </Stack>
          )
        },
        {
          accessor: ApplicationSortEnum.COMPANY,
          title: t('company'),
          sortable: true,
          render: application => (
            <Group gap={4} wrap="nowrap">
              <Anchor component={Link} href={`/companies/${encodeURIComponent(application.companyKey)}`} c="inherit" underline="hover">
                {application.company}
              </Anchor>
              {application.country ? (
                <Text size="sm" c="dimmed">
                  · {application.country}
                </Text>
              ) : null}
            </Group>
          )
        },
        { accessor: 'status', title: t('status'), render: application => <ApplicationStatusBadge status={application.status} /> },
        {
          accessor: 'channel',
          title: t('channel'),
          render: application =>
            application.channel ? (
              tEnums(`channel.${application.channel}`)
            ) : (
              <Text size="sm" c="dimmed" fs="italic">
                {t('noChannel')}
              </Text>
            )
        },
        {
          accessor: ApplicationSortEnum.APPLIED_AT,
          title: t('appliedAt'),
          sortable: true,
          render: application => (
            <Text size="sm" style={{ whiteSpace: 'nowrap' }}>
              {format.dateTime(new Date(application.appliedAt), 'date')}
            </Text>
          )
        },
        {
          accessor: ApplicationSortEnum.STATUS_AT,
          title: t('statusAt'),
          sortable: true,
          render: application => (
            <Text size="sm" style={{ whiteSpace: 'nowrap' }}>
              {format.dateTime(dayStart(application.statusAt), 'date')}
            </Text>
          )
        },
        {
          accessor: 'days',
          title: t('days'),
          textAlign: 'right',
          render: application => daysSince(application.statusAt, now)
        }
      ]}
    />
  );
}
