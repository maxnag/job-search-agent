'use client';

import { Anchor, Badge, Group, Text } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';
import { DataTable } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';

import type { ResumeVersionListType } from '@/server/schemas/resume-version-list.schema';

/**
 * A row of the table
 */
type ResumeRowType = ResumeVersionListType[number];

/**
 * Props of the table of versions
 */
interface IResumeTableProps {
  /**
   * The versions, the latest first
   *
   * @var {ResumeVersionListType}
   */
  readonly versions: ResumeVersionListType;
}

/**
 * The uploaded versions of every profile, the latest first; the current one of each profile — the one its vacancies
 * are matched by — is marked. The name of a file opens its PDF in a new tab
 *
 * @param {IResumeTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ResumeTable({ versions }: Readonly<IResumeTableProps>): React.JSX.Element {
  const t = useTranslations('resumes.table');
  const format = useFormatter();

  return (
    <DataTable<ResumeRowType>
      withTableBorder
      borderRadius="sm"
      striped
      minHeight={120}
      idAccessor="resumeId"
      records={[...versions]}
      noRecordsText={t('empty')}
      columns={[
        { accessor: 'profile', title: t('profile'), render: version => <Text fw={500}>{version.profile}</Text> },
        {
          accessor: 'fileName',
          title: t('fileName'),
          render: version => (
            <Anchor href={`/api/resume-files/${version.resumeId}`} target="_blank" rel="noopener noreferrer" size="sm">
              <Group gap={4} component="span" wrap="nowrap">
                {version.fileName} <IconExternalLink size={14} />
              </Group>
            </Anchor>
          )
        },
        {
          accessor: 'uploadedAt',
          title: t('uploadedAt'),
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
