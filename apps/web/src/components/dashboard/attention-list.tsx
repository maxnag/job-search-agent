import { Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconCircleCheck } from '@tabler/icons-react';
import { getTranslations } from 'next-intl/server';

import { AnchorLink } from '@/components/anchor-link';

/**
 * What waits for the owner
 */
interface IAttentionCounts {
  /**
   * Fitting vacancies of the default list of vacancies not opened yet
   *
   * @var {number}
   */
  readonly unviewed: number;

  /**
   * Replies tied to no application
   *
   * @var {number}
   */
  readonly unmatchedMail: number;

  /**
   * Switched-on sources the crawler stopped
   *
   * @var {number}
   */
  readonly stoppedSources: number;

  /**
   * Applications with no answer for longer than the silent time
   *
   * @var {number}
   */
  readonly silentApplications: number;
}

/**
 * Props of the list
 */
interface IAttentionListProps {
  /**
   * The counts
   *
   * @var {IAttentionCounts}
   */
  readonly counts: IAttentionCounts;
}

/**
 * Addresses of the lists that show each count. The vacancies name a filter of the default list so the remembered one
 * is not restored; the silent applications — every one sent or only with a receipt, the oldest first, opened or not,
 * in any country
 *
 * @type {Readonly<Record<keyof IAttentionCounts, string>>}
 */
const HREFS: Readonly<Record<keyof IAttentionCounts, string>> = {
  unviewed: '/vacancies?viewed=false',
  unmatchedMail: '/applications/mail-replies',
  stoppedSources: '/sources',
  silentApplications: '/applications?status=applied&status=responded&country=&viewed=true&sort=appliedAt&order=asc'
};

/**
 * What needs the owner, each count a link to its list; nothing to show is said in one line
 *
 * @param {IAttentionListProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function AttentionList({ counts }: Readonly<IAttentionListProps>): Promise<React.JSX.Element> {
  const t = await getTranslations('home.attention');
  const items = (Object.keys(HREFS) as (keyof IAttentionCounts)[]).filter(key => counts[key] > 0);

  if (items.length === 0) {
    return (
      <Group gap="xs">
        <ThemeIcon color="teal" variant="light" radius="xl" size="sm">
          <IconCircleCheck size={14} />
        </ThemeIcon>
        <Text size="sm">{t('allClear')}</Text>
      </Group>
    );
  }

  return (
    <Stack gap="xs">
      {items.map(key => (
        <AnchorLink key={key} href={HREFS[key]} size="sm">
          {t(key, { count: counts[key] })}
        </AnchorLink>
      ))}
    </Stack>
  );
}
