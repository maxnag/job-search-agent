import { Stack } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { ListHeader } from '@/components/list-header';
import { VacancyList } from '@/components/vacancies/vacancy-list';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { filterPanelFold, listUIState } from '@/ui-state/ui-state.server';
import { parseVacancySearch, toVacancyAPIQuery } from '@/vacancies/vacancy-search.helper';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.vacancies');

  return { title: t('title') };
}

/**
 * Section vacancies: the filters come from the address, the server reads the page of the list and the values of the
 * filters from the API at once and hands them to the client list, with the fold of the filters this kind of device had
 * last time. Opened without filters, the list comes back with the ones the owner left
 *
 * @param {PageProps<'/[locale]/vacancies'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function VacanciesPage({ searchParams }: Readonly<PageProps<'/[locale]/vacancies'>>): Promise<React.JSX.Element> {
  const { state, query, remembered } = await listUIState(UIStatePageEnum.VACANCIES, await searchParams);
  const search = parseVacancySearch(query);
  const [t, list, options, phone] = await Promise.all([
    getTranslations('pages.vacancies'),
    vacanciesAPI.list(toVacancyAPIQuery(search)),
    vacanciesAPI.filterOptions(),
    isPhone()
  ]);

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <ListHeader title={t('title')} subtitle={t('total', { total: list.total })} />
      <VacancyList
        list={list}
        options={options}
        search={search}
        phone={phone}
        filtersFold={filterPanelFold(state, UIFilterPanelEnum.VACANCIES, phone)}
      />
    </Stack>
  );
}
