import { Stack } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { parseApplicationSearch, toApplicationAPIQuery } from '@/applications/application-search.helper';
import { ApplicationList } from '@/components/applications/application-list';
import { ApplicationTabs } from '@/components/applications/application-tabs';
import { ListHeader } from '@/components/list-header';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { filterPanelFold, listUIState } from '@/ui-state/ui-state.server';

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
 * Section applications: the vacancies the owner applied to, with the status of each, and the tab of the replies that
 * wait for the owner. The filters come from the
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
  const [t, list, options, phone, mail] = await Promise.all([
    getTranslations('pages.applications'),
    applicationsAPI.list(toApplicationAPIQuery(search)),
    vacanciesAPI.filterOptions(),
    isPhone(),
    mailRepliesAPI.count()
  ]);

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <ListHeader title={t('title')} subtitle={t('total', { total: list.total })} />
      <ApplicationTabs active="applications" mailTotal={mail.total} />
      <ApplicationList
        list={list}
        search={search}
        countries={options.countries}
        phone={phone}
        filtersFold={filterPanelFold(state, UIFilterPanelEnum.APPLICATIONS, phone)}
      />
    </Stack>
  );
}
