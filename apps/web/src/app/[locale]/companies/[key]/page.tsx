import { Stack } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { ViewedKindEnum } from '@job-agent/shared';

import { parseCompanySearch, toCompanyQuery } from '@/companies/company-search.helper';
import { ButtonLink } from '@/components/button-link';
import { CompanyHeader } from '@/components/companies/company-header';
import { TableSkeleton } from '@/components/table-skeleton';
import { VacancyList } from '@/components/vacancies/vacancy-list';
import { MarkViewed } from '@/components/viewed/mark-viewed';
import { companiesAPI } from '@/server/api/companies.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { FILTER_PANEL_COOKIE, parseFilterPanelCookie } from '@/vacancies/filter-panel.cookie';
import { parseVacancySearch, toVacancyAPIQuery } from '@/vacancies/vacancy-search.helper';
import { VACANCY_SEARCH_NONE } from '@/vacancies/vacancy-search.schema';

/**
 * Title of the browser tab — the name of the company
 *
 * @param {PageProps<'/[locale]/companies/[key]'>} props
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata({ params }: PageProps<'/[locale]/companies/[key]'>): Promise<Metadata> {
  const company = await companiesAPI.get((await params).key).catch(() => undefined);

  if (company) {
    return { title: company.name };
  }

  const t = await getTranslations('pages.companies');

  return { title: t('title') };
}

/**
 * Props of the list of a company
 */
interface ICompanyVacanciesProps {
  /**
   * Key of the company
   *
   * @var {string}
   */
  readonly companyKey: string;

  /**
   * Query of the address
   *
   * @var {Record<string, string | string[] | undefined>}
   */
  readonly query: Record<string, string | string[] | undefined>;
}

/**
 * The vacancies of the company — the list of `/vacancies` without its defaults. An async component of its own: the
 * page sends the head at once and streams this part in when the API answers
 *
 * @param {ICompanyVacanciesProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function CompanyVacancies({ companyKey, query }: Readonly<ICompanyVacanciesProps>): Promise<React.JSX.Element> {
  const search = parseVacancySearch(query, VACANCY_SEARCH_NONE);
  const [list, options, phone, jar] = await Promise.all([
    vacanciesAPI.list(toVacancyAPIQuery(search, companyKey)),
    vacanciesAPI.filterOptions(),
    isPhone(),
    cookies()
  ]);
  const filtersOpened = parseFilterPanelCookie(jar.get(FILTER_PANEL_COOKIE)?.value)[phone ? 'phone' : 'desktop'] ?? !phone;

  return <VacancyList list={list} options={options} search={search} phone={phone} filtersOpened={filtersOpened} companyKey={companyKey} />;
}

/**
 * A company at `/companies/<key>`: its head, then its vacancies with the filters of the list. The head is read before
 * anything is sent — an unknown key answers 404 — and the list streams in behind a skeleton. `from` carries the
 * filters of the list of companies it was opened from
 *
 * @param {PageProps<'/[locale]/companies/[key]'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function CompanyPage({
  params,
  searchParams
}: Readonly<PageProps<'/[locale]/companies/[key]'>>): Promise<React.JSX.Element> {
  const [{ key }, query] = await Promise.all([params, searchParams]);
  const company = await companiesAPI.get(key);

  if (!company) {
    notFound();
  }

  const t = await getTranslations('companies.page');
  const { from, ...filters } = query;
  const back = typeof from === 'string' ? toCompanyQuery(parseCompanySearch(new URLSearchParams(from))).toString() : '';

  return (
    <Stack gap="md">
      <MarkViewed kind={ViewedKindEnum.COMPANY} recordKey={company.companyKey} isViewed={company.isViewed} />
      <ButtonLink
        href={back ? `/companies?${back}` : '/companies'}
        variant="subtle"
        leftSection={<IconArrowLeft size={16} />}
        w="fit-content"
        px="xs">
        {t('back')}
      </ButtonLink>
      <CompanyHeader company={company} />
      <Suspense fallback={<TableSkeleton />}>
        <CompanyVacancies companyKey={company.companyKey} query={filters} />
      </Suspense>
    </Stack>
  );
}
