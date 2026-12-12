'use client';

import { Badge, Group, Text } from '@mantine/core';
import { DataTable } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';

import { CompanySortEnum } from '@job-agent/shared';

import { toCompanyQuery } from '@/companies/company-search.helper';
import type { CompanySearchType } from '@/companies/company-search.schema';
import { listTableProps } from '@/components/list-table.helper';
import { SearchHighlight } from '@/components/search-highlight';
import { backQuery } from '@/search/back-query.helper';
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
  const back = backQuery(toCompanyQuery(search).toString());

  return (
    <DataTable<CompanyRowType>
      {...listTableProps<CompanyRowType, typeof search>({ list, search, sortable: SORTABLE, onChange, t })}
      idAccessor="companyKey"
      records={[...list.companies]}
      fetching={fetching}
      columns={[
        {
          accessor: CompanySortEnum.NAME,
          title: t('name'),
          sortable: true,
          render: company => (
            <RecordLink href={`/companies/${encodeURIComponent(company.companyKey)}${back}`} isViewed={company.isViewed}>
              <SearchHighlight text={company.name} query={search.q} />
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
