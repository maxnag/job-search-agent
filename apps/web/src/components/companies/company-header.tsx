import { Badge, Group, Stack, Text, Title } from '@mantine/core';
import { getFormatter, getTranslations } from 'next-intl/server';

import type { CompanyType } from '@/server/schemas/company.schema';
import { sourceVacanciesHref } from '@/vacancies/vacancy-search.helper';

import { AnchorLink } from '../anchor-link';
import { VERDICT_COLORS } from '../vacancies/verdict-badges';

/**
 * Props of the head of a company page
 */
interface ICompanyHeaderProps {
  /**
   * The company
   *
   * @var {CompanyType}
   */
  readonly company: CompanyType;
}

/**
 * Head of a company page: the name, what its vacancies count, the countries and the sources — each source opens the
 * list of its vacancies
 *
 * @param {ICompanyHeaderProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function CompanyHeader({ company }: Readonly<ICompanyHeaderProps>): Promise<React.JSX.Element> {
  const [t, tEnums, format] = await Promise.all([getTranslations('companies.page'), getTranslations('enums'), getFormatter()]);

  return (
    <Stack gap="xs">
      <Title order={2}>{company.name}</Title>
      <Group gap="xs">
        <Badge variant="default" tt="none">
          {t('open', { count: company.vacancies })}
        </Badge>
        <Badge color={VERDICT_COLORS.fit} variant="light" tt="none">
          {tEnums('verdict.fit')}: {company.fit}
        </Badge>
        <Badge color={VERDICT_COLORS.almost} variant="light" tt="none">
          {tEnums('verdict.almost')}: {company.almost}
        </Badge>
        <Badge variant="outline" color="gray" tt="none">
          {tEnums('lastAction.interested')}: {company.interested}
        </Badge>
        <Badge variant="outline" color="gray" tt="none">
          {tEnums('lastAction.applied')}: {company.applied}
        </Badge>
        {company.closed > 0 ? (
          <Badge variant="outline" color="gray" tt="none">
            {t('closed', { count: company.closed })}
          </Badge>
        ) : null}
      </Group>
      <Group gap="xs">
        {company.countries.length > 0 ? (
          <Text size="sm" c="dimmed">
            {company.countries.join(', ')} ·
          </Text>
        ) : null}
        <Text size="sm" c="dimmed">
          {t('sources')}:
        </Text>
        {company.sources.map(source => (
          <AnchorLink key={source.sourceId} href={sourceVacanciesHref(source.sourceId)} size="sm">
            {source.name}
          </AnchorLink>
        ))}
        <Text size="sm" c="dimmed">
          · {t('lastSeenAt', { date: format.dateTime(new Date(company.lastSeenAt), 'dateTime') })}
        </Text>
      </Group>
    </Stack>
  );
}
