'use client';

import { Badge, Text } from '@mantine/core';
import { DataTable, type DataTableSortStatus } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { ResumeSortEnum, SortOrderEnum, ViewedKindEnum } from '@job-agent/shared';

import { usePathname, useRouter } from '@/i18n/navigation';
import { toResumeQuery } from '@/resumes/resume-search.helper';
import type { ResumeSearchType } from '@/resumes/resume-search.schema';
import type { ResumeVersionListType } from '@/server/schemas/resume-version-list.schema';

import { ExternalRecordLink } from '../viewed/external-record-link';

/**
 * A row of the table
 */
type ResumeRowType = ResumeVersionListType[number];

/**
 * Columns the API can sort by
 *
 * @type {ReadonlySet<string>}
 */
const SORTABLE: ReadonlySet<string> = new Set(Object.values(ResumeSortEnum));

/**
 * Props of the table of versions
 */
interface IResumeTableProps {
  /**
   * The versions, in the order of the address
   *
   * @var {ResumeVersionListType}
   */
  readonly versions: ResumeVersionListType;

  /**
   * Order of the address
   *
   * @var {ResumeSearchType}
   */
  readonly search: ResumeSearchType;
}

/**
 * The uploaded versions of every profile, the latest first; the current one of each profile — the one its vacancies
 * are matched by — is marked. The name of a file opens its PDF in a new tab
 *
 * @param {IResumeTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ResumeTable({ versions, search }: Readonly<IResumeTableProps>): React.JSX.Element {
  const t = useTranslations('resumes.table');
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const sortStatus: DataTableSortStatus<ResumeRowType> = {
    columnAccessor: search.sort,
    direction: search.order === SortOrderEnum.ASC ? 'asc' : 'desc'
  };

  /**
   * Open the list in another order
   *
   * @param {ResumeSearchType} next
   *
   * @returns {void}
   */
  function update(next: ResumeSearchType): void {
    const query = toResumeQuery(next).toString();

    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return (
    <DataTable<ResumeRowType>
      withTableBorder
      borderRadius="sm"
      striped
      minHeight={120}
      idAccessor="resumeId"
      records={[...versions]}
      fetching={isPending}
      sortStatus={sortStatus}
      onSortStatusChange={status => {
        if (SORTABLE.has(String(status.columnAccessor))) {
          update({
            sort: status.columnAccessor as ResumeSortEnum,
            order: status.direction === 'asc' ? SortOrderEnum.ASC : SortOrderEnum.DESC
          });
        }
      }}
      noRecordsText={t('empty')}
      columns={[
        { accessor: ResumeSortEnum.ID, title: t('id'), sortable: true, render: row => row.resumeId },
        { accessor: 'profile', title: t('profile'), render: version => <Text fw={500}>{version.profile}</Text> },
        {
          accessor: 'fileName',
          title: t('fileName'),
          render: version => (
            <ExternalRecordLink
              href={`/api/resume-files/${version.resumeId}`}
              kind={ViewedKindEnum.RESUME}
              recordKey={String(version.resumeId)}
              isViewed={version.isViewed}
              size="sm">
              {version.fileName}
            </ExternalRecordLink>
          )
        },
        {
          accessor: ResumeSortEnum.UPLOADED_AT,
          title: t('uploadedAt'),
          sortable: true,
          render: version => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {format.dateTime(new Date(version.uploadedAt), 'dateTime')}
            </Text>
          )
        },
        {
          accessor: 'experienceYears',
          title: t('experience'),
          textAlign: 'right',
          render: version => (version.experienceYears === null ? '—' : format.number(version.experienceYears, { maximumFractionDigits: 1 }))
        },
        { accessor: 'model', title: t('model') },
        {
          accessor: 'isCurrent',
          title: '',
          render: version =>
            version.isCurrent ? (
              <Badge color="teal" variant="light" size="sm" tt="none">
                {t('current')}
              </Badge>
            ) : null
        }
      ]}
    />
  );
}
