'use client';

import { Badge, Group, Text } from '@mantine/core';
import { DataTable, type DataTableSortStatus } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';

import { CompanySortEnum, SortOrderEnum, VACANCY_PAGE_SIZES } from '@job-agent/shared';

import { toCompanyQuery } from '@/companies/company-search.helper';
import type { CompanySearchType } from '@/companies/company-search.schema';
import type { CompanyListType } from '@/server/schemas/company-list.schema';

import { VERDICT_COLORS } from '../vacancies/verdict-badges';
import { RecordLink } from '../viewed/record-link';

/**
 * A row of the table
 */
type CompanyRowType = CompanyListType['companies'][number];

/**
 * Columns the table can be sorted by
 *
 * @type {ReadonlySet<string>}
 */
const SORTABLE: ReadonlySet<string> = new Set(Object.values(CompanySortEnum));

/**
 * Props of the table of companies
 */
interface ICompanyTableProps {
  /**
   * The page of the list
   *
   * @var {CompanyListType}
   */
  readonly list: CompanyListType;

  /**
   * Filters of the page shown now
   *
   * @var {CompanySearchType}
   */
  readonly search: CompanySearchType;

  /**
   * True while the next page is loading
   *
   * @var {boolean}
   */
  readonly fetching: boolean;

  /**
   * Open the list with its page, size or order changed
   *
   * @var {(changes: Partial<CompanySearchType>) => void}
   */
  readonly onChange: (changes: Partial<CompanySearchType>) => void;
}

/**
 * The page of companies as a table: the name opens the company page, a column header sorts, the footer turns the
 * pages — all of it in the address
 *
 * @param {ICompanyTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function CompanyTable({ list, search, fetching, onChange }: Readonly<ICompanyTableProps>): React.JSX.Element {
  const t = useTranslations('companies.table');
  const tEnums = useTranslations('enums');
  const format = useFormatter();
  const from = toCompanyQuery(search).toString();
  const back = from ? `?from=${encodeURIComponent(from)}` : '';
  const sortStatus: DataTableSortStatus<CompanyRowType> = {
    columnAccessor: search.sort,
    direction: search.order === SortOrderEnum.ASC ? 'asc' : 'desc'
  };

  return (
    <DataTable<CompanyRowType>
      withTableBorder
      borderRadius="sm"
      striped
      highlightOnHover
      minHeight={180}
      idAccessor="companyKey"
      records={[...list.companies]}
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
            sort: status.columnAccessor as CompanySortEnum,
            order: status.direction === 'asc' ? SortOrderEnum.ASC : SortOrderEnum.DESC
          });
        }
      }}
      columns={[
        {
          accessor: CompanySortEnum.NAME,
          title: t('name'),
          sortable: true,
          render: company => (
            <RecordLink href={`/companies/${encodeURIComponent(company.companyKey)}${back}`} isViewed={company.isViewed}>
              {company.name}
            </RecordLink>
          )
        },
        { accessor: CompanySortEnum.VACANCIES, title: t('vacancies'), sortable: true, textAlign: 'right' },
        {
          accessor: CompanySortEnum.MATCHED,
          title: t('matched'),
          noWrap: true,
          width: 190,
          sortable: true,
          render: company => (
            <Group gap={4} wrap="nowrap">
              <Badge color={VERDICT_COLORS.fit} variant="light" size="sm" tt="none">
                {tEnums('verdict.fit')}: {company.fit}
              </Badge>
              <Badge color={VERDICT_COLORS.almost} variant="light" size="sm" tt="none">
                {tEnums('verdict.almost')}: {company.almost}
              </Badge>
            </Group>
          )
        },
        { accessor: 'interested', title: tEnums('lastAction.interested'), textAlign: 'right' },
        { accessor: 'applied', title: tEnums('lastAction.applied'), textAlign: 'right' },
        { accessor: 'countries', title: t('countries'), render: company => company.countries.join(', ') || '—' },
        { accessor: 'sources', title: t('sources'), render: company => company.sources.map(source => source.name).join(', ') },
        {
          accessor: CompanySortEnum.LAST_SEEN_AT,
          title: t('lastSeenAt'),
          sortable: true,
          render: company => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {format.dateTime(new Date(company.lastSeenAt), 'dateTime')}
            </Text>
          )
        }
      ]}
    />
  );
}
