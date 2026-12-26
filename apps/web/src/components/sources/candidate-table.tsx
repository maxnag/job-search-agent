'use client';

import { Badge, List, ListItem, Spoiler, Text } from '@mantine/core';
import { DataTable, type DataTableSortStatus } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZES,
  SortOrderEnum,
  SourceCandidateSortEnum,
  SourceCandidateStatusEnum,
  ViewedKindEnum
} from '@job-agent/shared';

import type { SourceCandidateListType } from '@/server/schemas/source-candidate-list.schema';
import type { SourceSearchType } from '@/sources/source-search.schema';
import { sourceVacanciesHref } from '@/vacancies/vacancy-search.helper';

import { AnchorLink } from '../anchor-link';
import { ExternalRecordLink } from '../viewed/external-record-link';
import { CandidateActions } from './candidate-actions';

/**
 * A row of the table
 */
type CandidateRowType = SourceCandidateListType[number];

/**
 * Colour of each state of a candidate
 *
 * @type {Readonly<Record<SourceCandidateStatusEnum, string>>}
 */
const STATUS_COLORS: Readonly<Record<SourceCandidateStatusEnum, string>> = {
  [SourceCandidateStatusEnum.PROPOSED]: 'blue',
  [SourceCandidateStatusEnum.ADDED]: 'teal',
  [SourceCandidateStatusEnum.IGNORED]: 'gray',
  [SourceCandidateStatusEnum.EMPTY]: 'gray',
  [SourceCandidateStatusEnum.UNREAD]: 'orange'
};

/**
 * Columns the API can sort by
 *
 * @type {ReadonlySet<string>}
 */
const SORTABLE: ReadonlySet<string> = new Set(Object.values(SourceCandidateSortEnum));

/**
 * Props of the table of candidates
 */
interface ICandidateTableProps {
  /**
   * The candidates
   *
   * @var {SourceCandidateListType}
   */
  readonly candidates: SourceCandidateListType;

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
 * The boards the discovery found, the latest checked first, each with *Add* / *Ignore*. The list comes whole; its pages
 * are turned here — a view of the browser, never the address. The titles of the examples come from the web — shown as
 * text only
 *
 * @param {ICandidateTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function CandidateTable({ candidates, fetching, search, onChange }: Readonly<ICandidateTableProps>): React.JSX.Element {
  const t = useTranslations('sources.candidates');
  const tSources = useTranslations('sources');
  const tEnums = useTranslations('enums');
  const format = useFormatter();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_LIST_PAGE_SIZE);
  const sortStatus: DataTableSortStatus<CandidateRowType> = {
    columnAccessor: search.candidateSort,
    direction: search.candidateOrder === SortOrderEnum.ASC ? 'asc' : 'desc'
  };
  const records = candidates.slice((page - 1) * pageSize, page * pageSize);

  return (
    <DataTable<CandidateRowType>
      withTableBorder
      borderRadius="sm"
      striped
      highlightOnHover
      minHeight={180}
      idAccessor="sourceCandidateId"
      records={records}
      sortStatus={sortStatus}
      onSortStatusChange={status => {
        if (SORTABLE.has(String(status.columnAccessor))) {
          setPage(1);
          onChange({
            candidateSort: status.columnAccessor as SourceCandidateSortEnum,
            candidateOrder: status.direction === 'asc' ? SortOrderEnum.ASC : SortOrderEnum.DESC
          });
        }
      }}
      fetching={fetching}
      noRecordsText={t('empty')}
      totalRecords={candidates.length}
      recordsPerPage={pageSize}
      page={page}
      onPageChange={setPage}
      recordsPerPageOptions={[...LIST_PAGE_SIZES]}
      onRecordsPerPageChange={size => {
        setPageSize(size);
        setPage(1);
      }}
      recordsPerPageLabel={t('perPage')}
      paginationText={({ from, to, totalRecords }) => t('pagination', { from, to, total: totalRecords })}
      columns={[
        { accessor: SourceCandidateSortEnum.ID, title: t('id'), sortable: true, render: row => row.sourceCandidateId },
        {
          accessor: 'actions',
          title: tSources('actions'),
          noWrap: true,
          render: candidate => <CandidateActions sourceCandidateId={candidate.sourceCandidateId} status={candidate.status} />
        },
        { accessor: 'company', title: t('company'), render: candidate => <Text fw={500}>{candidate.company}</Text> },
        { accessor: 'atsKind', title: t('ats'), render: candidate => tEnums(`atsKind.${candidate.atsKind}`) },
        {
          accessor: 'board',
          title: t('board'),
          render: candidate => (
            <ExternalRecordLink
              href={candidate.boardURL}
              kind={ViewedKindEnum.SOURCE_CANDIDATE}
              recordKey={String(candidate.sourceCandidateId)}
              isViewed={candidate.isViewed}
              size="sm">
              {candidate.board}
            </ExternalRecordLink>
          )
        },
        {
          accessor: 'status',
          title: t('status'),
          noWrap: true,
          render: candidate =>
            candidate.source ? (
              <AnchorLink href={sourceVacanciesHref(candidate.source.sourceId)} size="sm">
                <Badge color={STATUS_COLORS[candidate.status]} variant="light" size="sm" tt="none" style={{ cursor: 'pointer' }}>
                  {tEnums(`candidateStatus.${candidate.status}`)}
                </Badge>
              </AnchorLink>
            ) : (
              <Badge color={STATUS_COLORS[candidate.status]} variant="light" size="sm" tt="none">
                {tEnums(`candidateStatus.${candidate.status}`)}
              </Badge>
            )
        },
        { accessor: 'positions', title: t('positions'), textAlign: 'right' },
        { accessor: 'matching', title: t('matching'), textAlign: 'right' },
        { accessor: 'unknown', title: t('unknown'), textAlign: 'right' },
        {
          accessor: 'examples',
          title: t('examples'),
          render: candidate =>
            candidate.examples.length ? (
              <Spoiler
                maxHeight={36}
                showLabel={t('more')}
                hideLabel={t('less')}
                styles={{ control: { fontSize: 'var(--mantine-font-size-xs)' } }}>
                <List size="xs" spacing={0}>
                  {candidate.examples.map(example => (
                    <ListItem key={example}>{example}</ListItem>
                  ))}
                </List>
              </Spoiler>
            ) : (
              '—'
            )
        },
        {
          accessor: 'notifiedAt',
          title: t('notifiedAt'),
          render: candidate => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {candidate.notifiedAt === null ? '—' : format.dateTime(new Date(candidate.notifiedAt), 'dateTime')}
            </Text>
          )
        },
        {
          accessor: SourceCandidateSortEnum.CHECKED_AT,
          title: t('checkedAt'),
          sortable: true,
          render: candidate => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {format.dateTime(new Date(candidate.checkedAt), 'dateTime')}
            </Text>
          )
        }
      ]}
    />
  );
}
