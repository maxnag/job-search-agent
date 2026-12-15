import '@mantine/charts/styles.css';
import { Group, Paper, SimpleGrid, Skeleton, Stack, Title } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { UIStatePageEnum } from '@job-agent/shared';

import { ActivityChart } from '@/components/dashboard/activity-chart';
import { ApplicationStatusChart } from '@/components/dashboard/application-status-chart';
import { AttentionList } from '@/components/dashboard/attention-list';
import { FunnelChart } from '@/components/dashboard/funnel-chart';
import { PeriodSwitch } from '@/components/dashboard/period-switch';
import { StatTile } from '@/components/dashboard/stat-tile';
import { parseDashboardDays } from '@/dashboard/dashboard-search.helper';
import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { dashboardAPI } from '@/server/api/dashboard.a-p-i';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { RememberedAddress } from '@/ui-state/remembered-address';
import { listUIState } from '@/ui-state/ui-state.server';
import { parseVacancySearch, toVacancyAPIQuery } from '@/vacancies/vacancy-search.helper';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.home');

  return { title: t('title') };
}

/**
 * Props of a block of the page
 */
interface ISectionProps {
  /**
   * Title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Content
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * A titled block of the page
 *
 * @param {ISectionProps} props
 *
 * @returns {React.JSX.Element}
 */
function Section({ title, children }: Readonly<ISectionProps>): React.JSX.Element {
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Title order={4}>{title}</Title>
        {children}
      </Stack>
    </Paper>
  );
}

/**
 * Props of the summary
 */
interface IDashboardViewProps {
  /**
   * Days of the period
   *
   * @var {number}
   */
  readonly days: number;
}

/**
 * The summary of the period: the tiles of the applications and of the vacancies, what needs the owner, the funnel,
 * the statuses and the activity
 *
 * @param {IDashboardViewProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function DashboardView({ days }: Readonly<IDashboardViewProps>): Promise<React.JSX.Element> {
  const [t, dashboard, unviewed, mail] = await Promise.all([
    getTranslations('home'),
    dashboardAPI.get(days, DEFAULT_COUNTRIES),
    vacanciesAPI.list(toVacancyAPIQuery(parseVacancySearch({}))),
    mailRepliesAPI.count()
  ]);
  const { applications, previousApplications: before, vacancies, previousVacancies } = dashboard;

  return (
    <Stack gap="md">
      <Title order={4}>{t('applicationsTitle')}</Title>
      <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }}>
        <StatTile label={t('tiles.sent')} value={applications.sent} previous={before.sent} />
        <StatTile label={t('tiles.answered')} value={applications.answered} previous={before.answered} />
        <StatTile label={t('tiles.rejected')} value={applications.rejected} previous={before.rejected} riseIsBad />
        <StatTile label={t('tiles.interviews')} value={applications.interviews} previous={before.interviews} />
        <StatTile label={t('tiles.offers')} value={applications.offers} previous={before.offers} />
        <StatTile label={t('tiles.silent')} value={dashboard.applicationStatuses.silent} />
      </SimpleGrid>
      <Title order={4}>{t('vacanciesTitle')}</Title>
      <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }}>
        <StatTile label={t('tiles.found')} value={vacancies.found} previous={previousVacancies.found} />
        <StatTile label={t('tiles.matched')} value={vacancies.matched} previous={previousVacancies.matched} />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, lg: 2 }}>
        <Section title={t('attentionTitle')}>
          <AttentionList
            counts={{
              unviewed: unviewed.total,
              unmatchedMail: mail.total,
              stoppedSources: dashboard.stoppedSources,
              silentApplications: dashboard.applicationStatuses.silent
            }}
          />
        </Section>
        <Section title={t('statusesTitle')}>
          <ApplicationStatusChart statuses={dashboard.applicationStatuses} />
        </Section>
      </SimpleGrid>
      <Section title={t('funnelTitle')}>
        <FunnelChart links={dashboard.funnel} />
      </Section>
      <Section title={t('activityTitle')}>
        <ActivityChart activity={dashboard.activity} bucket={dashboard.bucket} />
      </Section>
    </Stack>
  );
}

/**
 * The home page: the summary of the last days — today, 3, 7 or 30, from the address or as the owner left it. The
 * summary streams in, the title and the switch come at once
 *
 * @param {PageProps<'/[locale]'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function HomePage({ searchParams }: Readonly<PageProps<'/[locale]'>>): Promise<React.JSX.Element> {
  const { query, remembered } = await listUIState(UIStatePageEnum.HOME, await searchParams);
  const days = parseDashboardDays(query);
  const t = await getTranslations('pages.home');

  return (
    <Stack gap="md">
      <RememberedAddress query={remembered} />
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>{t('title')}</Title>
        <PeriodSwitch days={days} />
      </Group>
      <Suspense key={days} fallback={<Skeleton h={480} radius="md" />}>
        <DashboardView days={days} />
      </Suspense>
    </Stack>
  );
}
