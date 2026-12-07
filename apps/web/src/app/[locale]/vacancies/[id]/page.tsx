import { Box, Stack } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ViewedKindEnum } from '@job-agent/shared';

import { ButtonLink } from '@/components/button-link';
import { VacancyCard } from '@/components/vacancies/vacancy-card';
import { MarkViewed } from '@/components/viewed/mark-viewed';
import { queryRecord } from '@/search/query-record.helper';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { parseVacancySearch, toVacancyQuery } from '@/vacancies/vacancy-search.helper';
import { VACANCY_SEARCH_COMPANY, VACANCY_SEARCH_DEFAULTS } from '@/vacancies/vacancy-search.schema';

/**
 * Layer of the bar with the way back: over the card, under the header of the application, the windows and the lists
 *
 * @type {number}
 */
const STICKY_BAR_Z_INDEX = 10;

/**
 * The vacancy id of the address; undefined for anything but a positive whole number
 *
 * @param {string} id
 *
 * @returns {number | undefined}
 */
function vacancyIdOf(id: string): number | undefined {
  return /^[1-9]\d*$/.test(id) ? +id : undefined;
}

/**
 * Title of the browser tab — the title of the vacancy
 *
 * @param {PageProps<'/[locale]/vacancies/[id]'>} props
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata({ params }: PageProps<'/[locale]/vacancies/[id]'>): Promise<Metadata> {
  const vacancyId = vacancyIdOf((await params).id);
  const vacancy = vacancyId === undefined ? undefined : await vacanciesAPI.get(vacancyId).catch(() => undefined);

  if (vacancy) {
    return { title: `${vacancy.title} · ${vacancy.company}` };
  }

  const t = await getTranslations('pages.vacancy');

  return { title: t('title') };
}

/**
 * Card of a vacancy at `/vacancies/<id>`. `from` carries the filters of the list it was opened from — read through
 * the same schema as the list, so only known filters go back into the link; `company` names the company page it was
 * opened from, whose list has the countries of the search as its only default
 *
 * @param {PageProps<'/[locale]/vacancies/[id]'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function VacancyPage({
  params,
  searchParams
}: Readonly<PageProps<'/[locale]/vacancies/[id]'>>): Promise<React.JSX.Element> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const vacancyId = vacancyIdOf(id);
  const vacancy = vacancyId === undefined ? undefined : await vacanciesAPI.get(vacancyId);

  if (!vacancy) {
    notFound();
  }

  const t = await getTranslations('vacancies.card');
  const company = typeof query.company === 'string' && query.company ? query.company : undefined;
  const defaults = company === undefined ? VACANCY_SEARCH_DEFAULTS : VACANCY_SEARCH_COMPANY;
  const from =
    typeof query.from === 'string' ? toVacancyQuery(parseVacancySearch(queryRecord(query.from), defaults), defaults).toString() : '';
  const list = company === undefined ? '/vacancies' : `/companies/${encodeURIComponent(company)}`;

  return (
    <Stack gap="md">
      <MarkViewed kind={ViewedKindEnum.VACANCY} recordKey={String(vacancyId)} isViewed={vacancy.isViewed} />
      <Box pos="sticky" top="var(--app-shell-header-height)" bg="var(--mantine-color-body)" py={4} style={{ zIndex: STICKY_BAR_Z_INDEX }}>
        <ButtonLink
          href={from ? `${list}?${from}` : list}
          variant="subtle"
          leftSection={<IconArrowLeft size={16} />}
          w="fit-content"
          px="xs">
          {company === undefined ? t('back') : t('backToCompany')}
        </ButtonLink>
      </Box>
      <VacancyCard vacancy={vacancy} />
    </Stack>
  );
}
