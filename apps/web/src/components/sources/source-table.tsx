'use client';

import { Anchor, Badge, Group, Text, Tooltip } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';
import { DataTable } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import type { SourceListType } from '@/server/schemas/source-list.schema';
import { sourceVacanciesHref } from '@/vacancies/vacancy-search.helper';

import { VERDICT_COLORS } from '../vacancies/verdict-badges';
import { SourceStatusBadge } from './source-status-badge';

/**
 * A row of the table
 */
type SourceRowType = SourceListType[number];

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
export function SourceTable({ sources, fetching }: Readonly<ISourceTableProps>): React.JSX.Element {
  const t = useTranslations('sources.table');
  const tEnums = useTranslations('enums');
  const format = useFormatter();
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
      fetching={fetching}
      noRecordsText={t('empty')}
      columns={[
        {
          accessor: 'name',
          title: t('name'),
          render: source => (
            <Anchor href={source.url} target="_blank" rel="noopener noreferrer" fw={500}>
              <Group gap={4} component="span" wrap="nowrap">
                {source.name} <IconExternalLink size={14} />
              </Group>
            </Anchor>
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
              label={t('countriesHint', { countries: DEFAULT_COUNTRIES.join(', ') })}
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
              label={t('countriesHint', { countries: DEFAULT_COUNTRIES.join(', ') })}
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
