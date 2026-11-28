import { Group, Stack, Text, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ResumeTable } from '@/components/resumes/resume-table';
import { ResumeUploadForm } from '@/components/resumes/resume-upload-form';
import { getResumeProfiles, getResumes } from '@/server/a-p-i-client';
import { isPhone } from '@/server/device';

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
 * profile is its current version
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function ResumesPage(): Promise<React.JSX.Element> {
  const [t, versions, profiles, phone] = await Promise.all([
    getTranslations('pages.resumes'),
    getResumes(),
    getResumeProfiles(),
    isPhone()
  ]);

  return (
    <Stack gap="lg">
      <Stack gap={2}>
        <Title order={2}>{t('title')}</Title>
        <Text c="dimmed" size="sm">
          {t('description')}
        </Text>
      </Stack>
      <Group>
        <ResumeUploadForm profiles={profiles} phone={phone} />
      </Group>
      <ResumeTable versions={versions} />
    </Stack>
  );
}
