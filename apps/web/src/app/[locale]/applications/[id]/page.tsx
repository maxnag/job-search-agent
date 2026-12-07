import { Anchor, Badge, Card, Group, Stack, Text, Title } from '@mantine/core';
import { IconArrowLeft, IconExternalLink, IconFileTypePdf } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { VacancyStageEnum, ViewedKindEnum } from '@job-agent/shared';

import { parseApplicationSearch, toApplicationQuery } from '@/applications/application-search.helper';
import { AnchorLink } from '@/components/anchor-link';
import { ApplicationChannelSelect } from '@/components/applications/application-channel-select';
import { ApplicationHistory } from '@/components/applications/application-history';
import { ApplicationStatusBadge } from '@/components/applications/application-status-badge';
import { ButtonLink } from '@/components/button-link';
import { MarkViewed } from '@/components/viewed/mark-viewed';
import { queryRecord } from '@/search/query-record.helper';
import { applicationsAPI } from '@/server/api/applications.a-p-i';

/**
 * The application id of the address; undefined for anything but a positive whole number
 *
 * @param {string} id
 *
 * @returns {number | undefined}
 */
function applicationIdOf(id: string): number | undefined {
  return /^[1-9]\d*$/.test(id) ? +id : undefined;
}

/**
 * Title of the browser tab — the vacancy of the application
 *
 * @param {PageProps<'/[locale]/applications/[id]'>} props
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata({ params }: PageProps<'/[locale]/applications/[id]'>): Promise<Metadata> {
  const applicationId = applicationIdOf((await params).id);
  const application = applicationId === undefined ? undefined : await applicationsAPI.get(applicationId).catch(() => undefined);
  const t = await getTranslations('pages.application');

  if (application) {
    return { title: `${t('title')} · ${application.vacancy.title} · ${application.vacancy.company}` };
  }

  return { title: t('title') };
}

/**
 * Card of an application at `/applications/<id>`: its vacancy, how it was sent, the resume it went with, the history of
 * its statuses and the form of a new one. `from` carries the filters of the list it was opened from
 *
 * @param {PageProps<'/[locale]/applications/[id]'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function ApplicationPage({
  params,
  searchParams
}: Readonly<PageProps<'/[locale]/applications/[id]'>>): Promise<React.JSX.Element> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const applicationId = applicationIdOf(id);
  const application = applicationId === undefined ? undefined : await applicationsAPI.get(applicationId);

  if (!application) {
    notFound();
  }

  const [t, format] = await Promise.all([getTranslations('applications.card'), getFormatter()]);
  const from = typeof query.from === 'string' ? toApplicationQuery(parseApplicationSearch(queryRecord(query.from))).toString() : '';
  const { vacancy, resume } = application;
  const place = [vacancy.country, vacancy.city].filter(Boolean).join(', ');

  return (
    <Stack gap="md">
      <MarkViewed kind={ViewedKindEnum.APPLICATION} recordKey={String(applicationId)} isViewed={application.isViewed} />
      <ButtonLink
        href={from ? `/applications?${from}` : '/applications'}
        variant="subtle"
        leftSection={<IconArrowLeft size={16} />}
        w="fit-content"
        px="xs">
        {t('back')}
      </ButtonLink>

      <Stack gap={4}>
        <Group gap="xs">
          <Title order={2}>{vacancy.title}</Title>
          <ApplicationStatusBadge status={application.status} />
        </Group>
        <Group gap="xs">
          <AnchorLink href={`/companies/${encodeURIComponent(vacancy.companyKey)}`} fw={500} c="inherit" underline="hover">
            {vacancy.company}
          </AnchorLink>
          {place ? <Text c="dimmed">· {place}</Text> : null}
          {vacancy.stage === VacancyStageEnum.CLOSED ? (
            <Badge variant="outline" color="gray" tt="none">
              {t('closed')}
            </Badge>
          ) : null}
        </Group>
        <Group gap="md">
          <AnchorLink href={`/vacancies/${vacancy.vacancyId}`} size="sm">
            {t('vacancy')}
          </AnchorLink>
          <Anchor href={vacancy.applyURL} target="_blank" rel="noopener noreferrer" size="sm">
            <Group gap={4} component="span">
              {t('original')} <IconExternalLink size={14} />
            </Group>
          </Anchor>
        </Group>
      </Stack>

      <Card withBorder padding="md">
        <Stack gap="xs">
          <Group gap="xs">
            <Text size="sm" c="dimmed" w={120}>
              {t('appliedAt')}
            </Text>
            <Text size="sm">{format.dateTime(new Date(application.appliedAt), 'dateTime')}</Text>
          </Group>
          <Group gap="xs">
            <Text size="sm" c="dimmed" w={120}>
              {t('channel')}
            </Text>
            <ApplicationChannelSelect applicationId={application.applicationId} channel={application.channel} />
          </Group>
          <Group gap="xs">
            <Text size="sm" c="dimmed" w={120}>
              {t('resume')}
            </Text>
            {resume ? (
              <Anchor href={`/api/resume-files/${resume.resumeId}`} target="_blank" rel="noopener noreferrer" size="sm">
                <Group gap={4} component="span">
                  <IconFileTypePdf size={16} /> {resume.profile} · {resume.fileName}
                </Group>
              </Anchor>
            ) : (
              <Text size="sm" c="dimmed">
                {t('noResume')}
              </Text>
            )}
          </Group>
        </Stack>
      </Card>

      <ApplicationHistory key={application.events.length} applicationId={application.applicationId} events={application.events} />
    </Stack>
  );
}
