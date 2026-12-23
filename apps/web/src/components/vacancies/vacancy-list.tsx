'use client';

import { Stack } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { UIStatePageEnum } from '@job-agent/shared';

import { FilterPanel } from '@/components/filter-panel';
import { useListSearch } from '@/search/use-list-search';
import type { VacancyFilterOptionsType } from '@/server/schemas/vacancy-filter-options.schema';
import type { VacancyListType } from '@/server/schemas/vacancy-list.schema';
import type { IFilterPanelFold } from '@/ui-state/filter-panel-fold.interface';
import type { IVacancySearchDefaults } from '@/vacancies/vacancy-search-defaults.interface';
import { toVacancyQuery } from '@/vacancies/vacancy-search.helper';
import { VACANCY_SEARCH_COMPANY, VACANCY_SEARCH_DEFAULTS, type VacancySearchType } from '@/vacancies/vacancy-search.schema';

import { VacancyFilterSets } from './vacancy-filter-sets';
import { VacancyFilters } from './vacancy-filters';
import { VacancyTable } from './vacancy-table';

/**
 * How many filters of the search are in force — an empty list or a missing value is no filter
 *
 * @param {VacancySearchType} search
 * @param {IVacancySearchDefaults} defaults Those of the list — showing the opened vacancies counts when it is not one of them
 *
 * @returns {number}
 */
function countFilters(search: VacancySearchType, defaults: IVacancySearchDefaults): number {
  const lists = [search.stage, search.verdict, search.country, search.level, search.lastAction];
  const values = [search.sourceId, search.city, search.workMode, search.sinceDays, search.q, search.company];

  const viewed = search.viewed === defaults.viewed ? 0 : 1;

  return lists.filter(values => values.length > 0).length + values.filter(value => value !== undefined).length + viewed;
}

/**
 * Props of the list of vacancies
 */
interface IVacancyListProps {
  /**
   * The page the server read for the address
   *
   * @var {VacancyListType}
   */
  readonly list: VacancyListType;

  /**
   * Values the filters offer
   *
   * @var {VacancyFilterOptionsType}
   */
  readonly options: VacancyFilterOptionsType;

  /**
   * Filters of the address
   *
   * @var {VacancySearchType}
   */
  readonly search: VacancySearchType;

  /**
   * The request came from a phone: the filters are compact
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * The fold of the filters of the page the list is on
   *
   * @var {IFilterPanelFold}
   */
  readonly filtersFold: IFilterPanelFold;

  /**
   * The list of one company page — its key: the countries of the search as the only default, no company filter, the
   * cards lead back to the company
   *
   * @var {string}
   */
  readonly companyKey?: string;
}

/**
 * Filters and the table of the list. Both change the address through one transition, so the table dims while the
 * server renders the next page — whichever of them started it. The filters fold away behind a button: open on a
 * computer, folded on a phone — told by the server from the `User-Agent`, so turning the phone changes nothing. Each
 * page the list is on has its own fold
 *
 * @param {IVacancyListProps} props
 *
 * @returns {React.JSX.Element}
 */
export function VacancyList({ list, options, search, phone, filtersFold, companyKey }: Readonly<IVacancyListProps>): React.JSX.Element {
  const t = useTranslations('vacancies.filters');
  const defaults: IVacancySearchDefaults = companyKey === undefined ? VACANCY_SEARCH_DEFAULTS : VACANCY_SEARCH_COMPANY;
  const { isPending, update } = useListSearch(
    search,
    changed => toVacancyQuery(changed, defaults),
    companyKey === undefined ? UIStatePageEnum.VACANCIES : undefined
  );

  return (
    <Stack gap="md">
      <FilterPanel
        label={t('toggle')}
        count={countFilters(search, defaults)}
        fold={filtersFold}
        aside={<VacancyFilterSets ofCompany={companyKey !== undefined} onChange={update} />}>
        <VacancyFilters search={search} options={options} compact={phone} ofCompany={companyKey !== undefined} onChange={update} />
      </FilterPanel>
      <VacancyTable list={list} search={search} defaults={defaults} companyKey={companyKey} fetching={isPending} onChange={update} />
    </Stack>
  );
}
