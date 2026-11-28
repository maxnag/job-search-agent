import { Stack, Text, Title } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import { ButtonLink } from '@/components/button-link';

/**
 * Shown for a company no vacancy has
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function CompanyNotFound(): Promise<React.JSX.Element> {
  const t = await getTranslations('companies.page');

  return (
    <Stack gap="sm" align="flex-start">
      <Title order={2}>{t('notFoundTitle')}</Title>
      <Text c="dimmed">{t('notFoundDescription')}</Text>
      <ButtonLink href="/companies" variant="light">
        {t('back')}
      </ButtonLink>
    </Stack>
  );
}
