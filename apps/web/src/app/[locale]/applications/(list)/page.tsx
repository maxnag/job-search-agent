import { Stack, Text, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UIStatePageEnum } from '@job-agent/shared';

import { parseApplicationSearch, toApplicationAPIQuery } from '@/applications/application-search.helper';
import { ApplicationList } from '@/components/applications/application-list';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { filtersOpened, listUIState } from '@/ui-state/ui-state.server';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.applications');

  return { title: t('title') };
}

/**
 * Section applications: the vacancies the owner applied to, with the status of each. The filters come from the
 * address; by default the applications still under way, the latest change first. The filters come folded as this
 * kind of device had them last time; opened without filters, the list comes back with the ones the owner left
 *
 * @param {PageProps<'/[locale]/applications'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function ApplicationsPage({
  searchParams
}: Readonly<PageProps<'/[locale]/applications'>>): Promise<React.JSX.Element> {
  const { state, query, remembered } = await listUIState(UIStatePageEnum.APPLICATIONS, await searchParams);
  const search = parseApplicationSearch(query);
  const [t, list, options, phone] = await Promise.all([
    getTranslations('pages.applications'),
    applicationsAPI.list(toApplicationAPIQuery(search)),
    vacanciesAPI.filterOptions(),
    isPhone()
  ]);

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <Stack gap={2}>
        <Title order={2}>{t('title')}</Title>
        <Text c="dimmed" size="sm">
          {t('total', { total: list.total })}
        </Text>
      </Stack>
      <ApplicationList
        list={list}
        search={search}
        countries={options.countries}
        phone={phone}
        filtersOpened={filtersOpened(state, phone)}
      />
    </Stack>
  );
}
