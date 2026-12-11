'use client';

import { MultiSelect, Select, SimpleGrid, Stack, Switch } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { APPLICATION_NO_CHANNEL, type ApplicationChannelEnum, ApplicationStatusEnum, UIStatePageEnum } from '@job-agent/shared';

import { toApplicationQuery } from '@/applications/application-search.helper';
import { APPLICATION_CHANNEL_FILTERS, APPLICATION_PERIODS, type ApplicationSearchType } from '@/applications/application-search.schema';
import { DebouncedText } from '@/components/debounced-text';
import { FilterPanel } from '@/components/filter-panel';
import { countryOptions } from '@/search/country-options.helper';
import { useListSearch } from '@/search/use-list-search';
import type { ApplicationListType } from '@/server/schemas/application-list.schema';

import { ApplicationTable } from './application-table';

/**
 * How many filters of the search are in force — an empty list or a missing value is no filter
 *
 * @param {ApplicationSearchType} search
 *
 * @returns {number}
 */
function countFilters(search: ApplicationSearchType): number {
  const lists = [search.status, search.channel, search.country];
  const values = [search.sinceDays, search.q];
  const viewed = search.viewed ? 1 : 0;

  return lists.filter(values => values.length > 0).length + values.filter(value => value !== undefined).length + viewed;
}

/**
 * Props of the list of applications
 */
interface IApplicationListProps {
  /**
   * The page the server read for the address
   *
   * @var {ApplicationListType}
   */
  readonly list: ApplicationListType;

  /**
   * Filters of the address
   *
   * @var {ApplicationSearchType}
   */
  readonly search: ApplicationSearchType;

  /**
   * Country codes the country filter offers
   *
   * @var {readonly string[]}
   */
  readonly countries: readonly string[];

  /**
   * The request came from a phone: the filters are compact
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * The filters start open — as the owner left them on this kind of device, open on a computer and folded on a phone
   * before the first press
   *
   * @var {boolean}
   */
  readonly filtersOpened: boolean;
}

/**
 * Filters and the table of the applications: both change the address through one transition, as the other lists. The
 * filters fold away behind a button, remembered per kind of device in the same cookie as the list of vacancies
 *
 * @param {IApplicationListProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplicationList({ list, search, countries, phone, filtersOpened }: Readonly<IApplicationListProps>): React.JSX.Element {
  const t = useTranslations('applications.filters');
  const tEnums = useTranslations('enums');
  const tCommon = useTranslations('common');
  const { isPending, update } = useListSearch(search, toApplicationQuery, UIStatePageEnum.APPLICATIONS);
  const size = phone ? 'xs' : 'sm';

  return (
    <Stack gap="md">
      <FilterPanel
        label={t('toggle')}
        count={countFilters(search)}
        phone={phone}
        initiallyOpened={filtersOpened}
        aside={
          <Switch
            size="xs"
            label={t('viewed')}
            checked={search.viewed}
            onChange={event => update({ viewed: event.currentTarget.checked })}
          />
        }>
        <SimpleGrid cols={phone ? { base: 2 } : { base: 1, sm: 2, md: 3, lg: 5 }} spacing={phone ? 'xs' : 'sm'} verticalSpacing="xs">
          <DebouncedText
            size={size}
            label={t('search')}
            placeholder={t('searchPlaceholder')}
            value={search.q}
            onApply={q => update({ q })}
          />
          <MultiSelect
            size={size}
            label={t('status')}
            placeholder={search.status.length ? undefined : t('any')}
            data={Object.values(ApplicationStatusEnum).map(value => ({ value, label: tEnums(`applicationStatus.${value}`) }))}
            value={search.status}
            onChange={status => update({ status: status })}
            clearable
          />
          <MultiSelect
            size={size}
            label={t('channel')}
            placeholder={search.channel.length ? undefined : t('any')}
            data={APPLICATION_CHANNEL_FILTERS.map(value => ({
              value,
              label: value === APPLICATION_NO_CHANNEL ? t('noChannel') : tEnums(`channel.${value as ApplicationChannelEnum}`)
            }))}
            value={search.channel}
            onChange={channel => update({ channel })}
            clearable
          />
          <MultiSelect
            size={size}
            label={t('country')}
            placeholder={search.country.length ? undefined : t('any')}
            data={countryOptions([...countries, ...search.country], tCommon('noCountry'))}
            value={search.country}
            onChange={country => update({ country })}
            clearable
            searchable
          />
          <Select
            size={size}
            label={t('period')}
            placeholder={t('anyTime')}
            data={APPLICATION_PERIODS.map(days => ({ value: String(days), label: t('days', { days }) }))}
            value={search.sinceDays === undefined ? null : String(search.sinceDays)}
            onChange={value => update({ sinceDays: value === null ? undefined : +value })}
            clearable
          />
        </SimpleGrid>
      </FilterPanel>
      <ApplicationTable list={list} search={search} fetching={isPending} onChange={update} />
    </Stack>
  );
}
