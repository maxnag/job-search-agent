'use client';

import { Alert, Anchor, Group, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconExternalLink } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';

import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';

import { AnchorLink } from '../anchor-link';

/**
 * Props of the warning about similar applications
 */
interface ISimilarApplicationsProps {
  /**
   * Applications to other vacancies that may be the same position, the latest sent first
   *
   * @var {VacancyCardType['similarApplications']}
   */
  readonly applications: VacancyCardType['similarApplications'];
}

/**
 * A yellow warning with a line per application to another vacancy that may be the same position: its id and title
 * open the page of that vacancy, the icon its original page in a new tab — the owner opens both and decides. Nothing
 * when there are none
 *
 * @param {ISimilarApplicationsProps} props
 *
 * @returns {React.JSX.Element | null}
 */
export function SimilarApplications({ applications }: Readonly<ISimilarApplicationsProps>): React.JSX.Element | null {
  const t = useTranslations('vacancies.similar');
  const tStatus = useTranslations('enums.applicationStatus');
  const format = useFormatter();

  if (applications.length === 0) {
    return null;
  }

  return (
    <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={18} />} title={t('title')}>
      <Stack gap={4}>
        <Text size="sm" c="dimmed">
          {t('hint')}
        </Text>
        {applications.map(application => (
          <Group key={application.applicationId} gap={6} wrap="wrap">
            <AnchorLink href={`/vacancies/${application.vacancyId}`} size="sm" fw={500}>
              #{application.vacancyId} · {application.title}
            </AnchorLink>
            <Anchor
              href={application.url}
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              aria-label={t('original')}
              title={t('original')}>
              <IconExternalLink size={14} />
            </Anchor>
            <Text size="sm">
              {t('line', {
                company: application.company,
                date: format.dateTime(new Date(application.appliedAt), 'dateTime'),
                status: tStatus(application.status)
              })}
            </Text>
          </Group>
        ))}
      </Stack>
    </Alert>
  );
}
