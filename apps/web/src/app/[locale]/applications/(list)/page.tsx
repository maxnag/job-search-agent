import { Stack, Text, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';

import { parseApplicationSearch, toApplicationAPIQuery } from '@/applications/application-search.helper';
import { ApplicationList } from '@/components/applications/application-list';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { FILTER_PANEL_COOKIE, parseFilterPanelCookie } from '@/vacancies/filter-panel.cookie';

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
 * kind of device had them last time
 *
 * @param {PageProps<'/[locale]/applications'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function ApplicationsPage({
  searchParams
}: Readonly<PageProps<'/[locale]/applications'>>): Promise<React.JSX.Element> {
  const search = parseApplicationSearch(await searchParams);
  const [t, list, options, phone, jar] = await Promise.all([
    getTranslations('pages.applications'),
    applicationsAPI.list(toApplicationAPIQuery(search)),
    vacanciesAPI.filterOptions(),
    isPhone(),
    cookies()
  ]);
  const filtersOpened = parseFilterPanelCookie(jar.get(FILTER_PANEL_COOKIE)?.value)[phone ? 'phone' : 'desktop'] ?? !phone;

  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Title order={2}>{t('title')}</Title>
        <Text c="dimmed" size="sm">
          {t('total', { total: list.total })}
        </Text>
      </Stack>
      <ApplicationList list={list} search={search} countries={options.countries} phone={phone} filtersOpened={filtersOpened} />
    </Stack>
  );
}
