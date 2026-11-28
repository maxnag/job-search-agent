import { Stack, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SourcesView } from '@/components/sources/sources-view';
import { getSourceCandidates, getSources } from '@/server/a-p-i-client';
import { isPhone } from '@/server/device';
import { parseSourceSearch, toCandidateAPIQuery, toSourceAPIQuery } from '@/sources/source-search.helper';
import { SourceTabEnum } from '@/sources/source-tab.enum';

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
  const search = parseSourceSearch(await searchParams);
  const onSources = search.tab === SourceTabEnum.SOURCES;
  const [t, sources, candidates, phone] = await Promise.all([
    getTranslations('pages.sources'),
    onSources ? getSources(toSourceAPIQuery(search)) : Promise.resolve([]),
    onSources ? Promise.resolve([]) : getSourceCandidates(toCandidateAPIQuery(search)),
    isPhone()
  ]);

  return (
    <Stack gap="md">
      <Title order={2}>{t('title')}</Title>
      <SourcesView search={search} sources={sources} candidates={candidates} phone={phone} />
    </Stack>
  );
}
