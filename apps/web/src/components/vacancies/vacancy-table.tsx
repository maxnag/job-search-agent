'use client';

import { Anchor, Badge, Text, Tooltip } from '@mantine/core';
import { DataTable } from 'mantine-datatable';
import { useFormatter, useTranslations } from 'next-intl';

import { VacancySortEnum, VacancyStageEnum } from '@job-agent/shared';

import { listTableProps } from '@/components/list-table.helper';
import { SearchHighlight } from '@/components/search-highlight';
import { Link } from '@/i18n/navigation';
import { backQuery } from '@/search/back-query.helper';
import type { VacancyListType } from '@/server/schemas/vacancy-list.schema';
import type { IVacancySearchDefaults } from '@/vacancies/vacancy-search-defaults.interface';
import { toVacancyQuery } from '@/vacancies/vacancy-search.helper';
import type { VacancySearchType } from '@/vacancies/vacancy-search.schema';

import { RecordLink } from '../viewed/record-link';
import { VacancyRowActions } from './vacancy-row-actions';
import { VerdictBadges } from './verdict-badges';

/**
 * A row of the table
 */
type VacancyRowType = VacancyListType['vacancies'][number];

/**
 * Columns the table can be sorted by
 *
 * @type {ReadonlySet<string>}
 */
const SORTABLE: ReadonlySet<string> = new Set(Object.values(VacancySortEnum));

/**
 * Props of the table of vacancies
 */
interface IVacancyTableProps {
  /**
   * The page of the list
   *
   * @var {VacancyListType}
   */
  readonly list: VacancyListType;

  /**
   * Filters of the page shown now
   *
   * @var {VacancySearchType}
   */
  readonly search: VacancySearchType;

  /**
   * Defaults of the list, left out of the link back from a card
   *
   * @var {IVacancySearchDefaults}
   */
  readonly defaults: IVacancySearchDefaults;

  /**
   * Key of the company of a company page — its cards lead back there, and the company is not a link
   *
   * @var {string}
   */
  readonly companyKey?: string;

  /**
   * True while the next page is loading
   *
   * @var {boolean}
   */
  readonly fetching: boolean;

  /**
   * Open the list with its page, size or order changed
   *
   * @var {(changes: Partial<VacancySearchType>) => void}
   */
  readonly onChange: (changes: Partial<VacancySearchType>) => void;
}

/**
 * The page of vacancies as a table: the title opens the card, a column header sorts, the footer turns the pages. The
 * page, its size and the order live in the address like the filters. Each row has *Interested / Skip* — a vacancy is
 * marked without opening it
 *
 * @param {IVacancyTableProps} props
 *
 * @returns {React.JSX.Element}
 */
export function VacancyTable({ list, search, defaults, companyKey, fetching, onChange }: Readonly<IVacancyTableProps>): React.JSX.Element {
  const t = useTranslations('vacancies.table');
  const tEnums = useTranslations('enums');
  const tFilters = useTranslations('vacancies.filters');
  const format = useFormatter();
  const back = backQuery(toVacancyQuery(search, defaults).toString(), { company: companyKey });

  return (
    <DataTable<VacancyRowType>
      {...listTableProps<VacancyRowType, typeof search>({ list, search, sortable: SORTABLE, onChange, t })}
      idAccessor="vacancyId"
      records={[...list.vacancies]}
      fetching={fetching}
      columns={[
        { accessor: VacancySortEnum.ID, title: t('id'), sortable: true, render: vacancy => vacancy.vacancyId },
        {
          accessor: 'actions',
          title: t('actions'),
          noWrap: true,
          render: vacancy => <VacancyRowActions vacancyId={vacancy.vacancyId} current={vacancy.lastAction} />
        },
        {
          accessor: VacancySortEnum.TITLE,
          title: t('title'),
          sortable: true,
          render: vacancy => (
            <RecordLink href={`/vacancies/${vacancy.vacancyId}${back}`} isViewed={vacancy.isViewed}>
              <SearchHighlight text={vacancy.title} query={search.q} />
            </RecordLink>
          )
        },
        {
          accessor: VacancySortEnum.COMPANY,
          title: t('company'),
          sortable: true,
          render: vacancy =>
            companyKey === undefined ? (
              <Anchor component={Link} href={`/companies/${encodeURIComponent(vacancy.companyKey)}`} c="inherit" underline="hover">
                <SearchHighlight text={vacancy.company} query={search.q} />
              </Anchor>
            ) : (
              <SearchHighlight text={vacancy.company} query={search.q} />
            )
        },
        {
          accessor: 'place',
          title: t('place'),
          render: vacancy => [vacancy.country, vacancy.city].filter(Boolean).join(', ') || '—'
        },
        {
          accessor: 'workMode',
          title: t('workMode'),
          render: vacancy => (vacancy.workMode ? tEnums(`workMode.${vacancy.workMode}`) : '—')
        },
        {
          accessor: 'level',
          title: t('level'),
          render: vacancy => (vacancy.level ? tEnums(`level.${vacancy.level}`) : '—')
        },
        {
          accessor: 'stage',
          title: t('stage'),
          render: vacancy =>
            vacancy.stage === VacancyStageEnum.SKIPPED ? (
              <Tooltip
                multiline
                w={320}
                withArrow
                events={{ hover: true, focus: true, touch: true }}
                label={vacancy.skipReason ?? tFilters('stageSkippedHint')}>
                <Badge variant="outline" color="gray" size="sm" tt="none" style={{ cursor: 'help' }}>
                  {tEnums(`stage.${vacancy.stage}`)}
                </Badge>
              </Tooltip>
            ) : (
              <Badge variant="outline" color="gray" size="sm" tt="none">
                {tEnums(`stage.${vacancy.stage}`)}
              </Badge>
            )
        },
        { accessor: 'verdicts', title: t('verdicts'), render: vacancy => <VerdictBadges verdicts={vacancy.verdicts} /> },
        {
          accessor: 'lastAction',
          title: t('lastAction'),
          render: vacancy => (vacancy.lastAction ? tEnums(`lastAction.${vacancy.lastAction}`) : '—')
        },
        {
          accessor: VacancySortEnum.FIRST_SEEN_AT,
          title: t('firstSeenAt'),
          sortable: true,
          render: vacancy => (
            <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
              {format.dateTime(new Date(vacancy.firstSeenAt), 'dateTime')}
            </Text>
          )
        }
      ]}
    />
  );
}
