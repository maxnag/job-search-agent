import { Stack } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UIStatePageEnum } from '@job-agent/shared';

import { parseCompanySearch, toCompanyAPIQuery } from '@/companies/company-search.helper';
import { CompanyList } from '@/components/companies/company-list';
import { ListHeader } from '@/components/list-header';
import { companiesAPI } from '@/server/api/companies.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { listUIState } from '@/ui-state/ui-state.server';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.companies');

  return { title: t('title') };
}

/**
 * Section companies: the vacancies grouped by company. The filters come from the address; by default only the
 * companies with a vacancy that fits or almost fits
 *
 * @param {PageProps<'/[locale]/companies'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function CompaniesPage({ searchParams }: Readonly<PageProps<'/[locale]/companies'>>): Promise<React.JSX.Element> {
  const { query, remembered } = await listUIState(UIStatePageEnum.COMPANIES, await searchParams);
  const search = parseCompanySearch(query);
  const [t, list, options, phone] = await Promise.all([
    getTranslations('pages.companies'),
    companiesAPI.list(toCompanyAPIQuery(search)),
    vacanciesAPI.filterOptions(),
    isPhone()
  ]);

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <ListHeader title={t('title')} subtitle={t('total', { total: list.total })} />
      <CompanyList list={list} search={search} countries={options.countries} phone={phone} />
    </Stack>
  );
}
