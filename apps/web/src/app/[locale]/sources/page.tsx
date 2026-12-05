import { Stack, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UIStatePageEnum } from '@job-agent/shared';

import { SourcesView } from '@/components/sources/sources-view';
import { sourcesAPI } from '@/server/api/sources.a-p-i';
import { isPhone } from '@/server/device';
import { parseSourceSearch, toCandidateAPIQuery, toSourceAPIQuery } from '@/sources/source-search.helper';
import { SourceTabEnum } from '@/sources/source-tab.enum';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { listUIState } from '@/ui-state/ui-state.server';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.sources');

  return { title: t('title') };
}

/**
 * Section sources: the sources and the boards the discovery found, one tab each — only the list of the open tab is
 * read from the API
 *
 * @param {PageProps<'/[locale]/sources'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function SourcesPage({ searchParams }: Readonly<PageProps<'/[locale]/sources'>>): Promise<React.JSX.Element> {
  const { query, remembered } = await listUIState(UIStatePageEnum.SOURCES, await searchParams);
  const search = parseSourceSearch(query);
  const onSources = search.tab === SourceTabEnum.SOURCES;
  const [t, sources, candidates, phone] = await Promise.all([
    getTranslations('pages.sources'),
    onSources ? sourcesAPI.list(toSourceAPIQuery(search)) : Promise.resolve([]),
    onSources ? Promise.resolve([]) : sourcesAPI.candidates(toCandidateAPIQuery(search)),
    isPhone()
  ]);

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <Title order={2}>{t('title')}</Title>
      <SourcesView search={search} sources={sources} candidates={candidates} phone={phone} />
    </Stack>
  );
}
