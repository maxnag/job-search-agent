import { Group, Stack, Text, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UIStatePageEnum } from '@job-agent/shared';

import { ResumeTable } from '@/components/resumes/resume-table';
import { ResumeUploadForm } from '@/components/resumes/resume-upload-form';
import { parseResumeSearch, toResumeAPIQuery } from '@/resumes/resume-search.helper';
import { resumesAPI } from '@/server/api/resumes.a-p-i';
import { isPhone } from '@/server/device';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { listUIState } from '@/ui-state/ui-state.server';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.resumes');

  return { title: t('title') };
}

/**
 * Section resumes: the upload — the same import as `pnpm cv:import` — and the uploaded versions. The latest upload of a
 * profile is its current version; the order of the list comes from the address
 *
 * @param {PageProps<'/[locale]/resumes'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function ResumesPage({ searchParams }: Readonly<PageProps<'/[locale]/resumes'>>): Promise<React.JSX.Element> {
  const { query, remembered } = await listUIState(UIStatePageEnum.RESUMES, await searchParams);
  const search = parseResumeSearch(query);
  const [t, versions, profiles, phone] = await Promise.all([
    getTranslations('pages.resumes'),
    resumesAPI.list(toResumeAPIQuery(search)),
    resumesAPI.profiles(),
    isPhone()
  ]);

  return (
    <Stack gap="lg">
      <RememberedAddress query={remembered} />
      <Stack gap={2}>
        <Title order={2}>{t('title')}</Title>
        <Text c="dimmed" size="sm">
          {t('description')}
        </Text>
      </Stack>
      <Group>
        <ResumeUploadForm profiles={profiles} phone={phone} />
      </Group>
      <ResumeTable versions={versions} search={search} />
    </Stack>
  );
}
