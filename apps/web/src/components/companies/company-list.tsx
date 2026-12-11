'use client';

import { Group, MultiSelect, SimpleGrid, Stack, Switch } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { UIStatePageEnum } from '@job-agent/shared';

import { toCompanyQuery } from '@/companies/company-search.helper';
import type { CompanySearchType } from '@/companies/company-search.schema';
import { DebouncedText } from '@/components/debounced-text';
import { countryOptions } from '@/search/country-options.helper';
import { useListSearch } from '@/search/use-list-search';
import type { CompanyListType } from '@/server/schemas/company-list.schema';

import { CompanyTable } from './company-table';

/**
 * Props of the list of companies
 */
interface ICompanyListProps {
  /**
   * The page the server read for the address
   *
   * @var {CompanyListType}
   */
  readonly list: CompanyListType;

  /**
   * Filters of the address
   *
   * @var {CompanySearchType}
   */
  readonly search: CompanySearchType;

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
}

/**
 * Filters and the table of the companies: both change the address through one transition, as the list of vacancies
 *
 * @param {ICompanyListProps} props
 *
 * @returns {React.JSX.Element}
 */
export function CompanyList({ list, search, countries, phone }: Readonly<ICompanyListProps>): React.JSX.Element {
  const t = useTranslations('companies.filters');
  const tCommon = useTranslations('common');
  const { isPending, update } = useListSearch(search, toCompanyQuery, UIStatePageEnum.COMPANIES);
  const size = phone ? 'xs' : 'sm';

  return (
    <Stack gap="md">
      <SimpleGrid cols={phone ? { base: 2 } : { base: 1, sm: 2, md: 3 }} spacing={phone ? 'xs' : 'sm'} verticalSpacing="xs">
        <DebouncedText size={size} label={t('search')} placeholder={t('searchPlaceholder')} value={search.q} onApply={q => update({ q })} />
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
        <Group gap="md" align="flex-end">
          <Switch
            size={size}
            label={t('matched')}
            checked={search.matched}
            onChange={event => update({ matched: event.currentTarget.checked })}
            mb={8}
          />
          <Switch
            size={size}
            label={t('closed')}
            checked={search.closed === true}
            onChange={event => update({ closed: event.currentTarget.checked || undefined })}
            mb={8}
          />
        </Group>
      </SimpleGrid>
      <CompanyTable list={list} search={search} fetching={isPending} onChange={update} />
    </Stack>
  );
}
