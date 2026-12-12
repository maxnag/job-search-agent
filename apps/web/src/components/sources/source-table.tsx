'use client';

import { Anchor, Badge, Group, Text, Tooltip } from '@mantine/core';
import { DataTable, type DataTableSortStatus } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';

import { SortOrderEnum, SourceSortEnum, ViewedKindEnum } from '@job-agent/shared';

import { Link } from '@/i18n/navigation';
import { countryLabel } from '@/search/country-options.helper';
import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import type { SourceListType } from '@/server/schemas/source-list.schema';
import type { SourceSearchType } from '@/sources/source-search.schema';
import { sourceVacanciesHref } from '@/vacancies/vacancy-search.helper';

import { VERDICT_COLORS } from '../vacancies/verdict-badges';
import { ExternalRecordLink } from '../viewed/external-record-link';
import { SourceActiveSwitch } from './source-active-switch';
import { SourceStatusBadge } from './source-status-badge';

/**
 * A row of the table
 */
type SourceRowType = SourceListType[number];

/**
 * Columns the API can sort by
 *
 * @type {ReadonlySet<string>}
 */
const SORTABLE: ReadonlySet<string> = new Set(Object.values(SourceSortEnum));

/**
 * Props of the table of sources
 */
interface ISourceTableProps {
  /**
   * The sources
   *
   * @var {SourceListType}
   */
  readonly sources: SourceListType;

  /**
   * True while the next list is loading
   *
   * @var {boolean}
   */
  readonly fetching: boolean;

  /**
   * The filters and the order of the section
   *
   * @var {SourceSearchType}
   */
  readonly search: SourceSearchType;

  /**
   * Open the section with its order changed
   *
   * @var {(changes: Partial<SourceSearchType>) => void}
   */
  readonly onChange: (changes: Partial<SourceSearchType>) => void;
}

/**
 * The sources as a table: the name opens the page or board of the source, the counts — in the default countries, as
 * the headers say — open the list of its vacancies,
 * the last error of the crawler shows on hover, or on a tap on a phone. The text of an error comes from the web — it is
 * shown as text only
 *
 * @param {ISourceTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SourceTable({ sources, fetching, search, onChange }: Readonly<ISourceTableProps>): React.JSX.Element {
  const t = useTranslations('sources.table');
  const tSources = useTranslations('sources');
  const tEnums = useTranslations('enums');
  const tCommon = useTranslations('common');
  const defaultCountries = DEFAULT_COUNTRIES.map(country => countryLabel(country, tCommon('noCountry'))).join(', ');
  const format = useFormatter();
  const sortStatus: DataTableSortStatus<SourceRowType> = {
    columnAccessor: search.sort,
    direction: search.order === SortOrderEnum.ASC ? 'asc' : 'desc'
  };
  const date = (value: string | null): string => (value === null ? '—' : format.dateTime(new Date(value), 'dateTime'));

  return (
    <DataTable<SourceRowType>
      withTableBorder
      borderRadius="sm"
      striped
      highlightOnHover
      minHeight={180}
      idAccessor="sourceId"
      records={[...sources]}
      sortStatus={sortStatus}
      onSortStatusChange={status => {
        if (SORTABLE.has(String(status.columnAccessor))) {
          onChange({
            sort: status.columnAccessor as SourceSortEnum,
            order: status.direction === 'asc' ? SortOrderEnum.ASC : SortOrderEnum.DESC
          });
        }
      }}
      fetching={fetching}
      noRecordsText={t('empty')}
      columns={[
        { accessor: SourceSortEnum.ID, title: t('id'), sortable: true, render: row => row.sourceId },
        {
          accessor: 'actions',
          title: tSources('actions'),
          noWrap: true,
          render: source => <SourceActiveSwitch sourceId={source.sourceId} name={source.name} isActive={source.isActive} />
        },
        {
          accessor: SourceSortEnum.NAME,
          title: t('name'),
          sortable: true,
          render: source => (
            <ExternalRecordLink
              href={source.url}
              kind={ViewedKindEnum.SOURCE}
              recordKey={String(source.sourceId)}
              isViewed={source.isViewed}>
              {source.name}
            </ExternalRecordLink>
          )
        },
        { accessor: 'fetchMode', title: t('fetchMode'), render: source => tEnums(`fetchMode.${source.fetchMode}`) },
        {
          accessor: 'isActive',
          title: t('active'),
          render: source => (
            <Badge color={source.isActive ? 'teal' : 'gray'} variant="dot" size="sm" tt="none">
              {source.isActive ? t('on') : t('off')}
            </Badge>
          )
        },
        {
          accessor: 'status',
          title: t('status'),
          noWrap: true,
          render: source =>
            source.lastError ? (
              <Tooltip multiline w={360} withArrow label={source.lastError} events={{ hover: true, focus: true, touch: true }}>
                <span style={{ cursor: 'help' }}>
                  <SourceStatusBadge status={source.status} />
                </span>
              </Tooltip>
            ) : (
              <SourceStatusBadge status={source.status} />
            )
        },
        {
          accessor: 'openVacancies',
          title: (
            <Tooltip
              withArrow
              label={t('countriesHint', { countries: defaultCountries })}
              events={{ hover: true, focus: true, touch: true }}>
              <span style={{ cursor: 'help' }}>{t('open')}</span>
            </Tooltip>
          ),
          textAlign: 'right',
          render: source => (
            <Anchor component={Link} href={sourceVacanciesHref(source.sourceId)}>
              {source.openVacancies}
            </Anchor>
          )
        },
        {
          accessor: 'matched',
          title: (
            <Tooltip
              withArrow
              label={t('countriesHint', { countries: defaultCountries })}
              events={{ hover: true, focus: true, touch: true }}>
              <span style={{ cursor: 'help' }}>{t('matched')}</span>
            </Tooltip>
          ),
          noWrap: true,
          width: 190,
          render: source => (
            <Group gap={4} wrap="nowrap">
              <Badge color={VERDICT_COLORS.fit} variant="light" size="sm" tt="none">
                {tEnums('verdict.fit')}: {source.fit}
              </Badge>
              <Badge color={VERDICT_COLORS.almost} variant="light" size="sm" tt="none">
                {tEnums('verdict.almost')}: {source.almost}
              </Badge>
            </Group>
          )
        },
        {
          accessor: 'lastScanAt',
          title: t('lastScanAt'),
          render: source => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {date(source.lastScanAt)}
            </Text>
          )
        },
        {
          accessor: 'lastVacancyAt',
          title: t('lastVacancyAt'),
          render: source => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {date(source.lastVacancyAt)}
            </Text>
          )
        }
      ]}
    />
  );
}
