import { Badge, Group } from '@mantine/core';
import { IconMailQuestion, IconSend } from '@tabler/icons-react';
import { getTranslations } from 'next-intl/server';

import { ButtonLink } from '@/components/button-link';

/**
 * The tabs of the section applications
 */
export type ApplicationTabType = 'applications' | 'mailReplies';

/**
 * Props of the tabs of the section applications
 */
interface IApplicationTabsProps {
  /**
   * The tab shown
   *
   * @var {ApplicationTabType}
   */
  readonly active: ApplicationTabType;

  /**
   * Number of the replies tied to no application
   *
   * @var {number}
   */
  readonly mailTotal: number;
}

/**
 * The two tabs of the section applications: the applications, and the replies the agent could not tie to one, with
 * their number
 *
 * @param {IApplicationTabsProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function ApplicationTabs({ active, mailTotal }: Readonly<IApplicationTabsProps>): Promise<React.JSX.Element> {
  const t = await getTranslations('applications.tabs');

  return (
    <Group gap="xs">
      <ButtonLink
        href="/applications"
        variant={active === 'applications' ? 'light' : 'subtle'}
        leftSection={<IconSend size={16} />}
        aria-current={active === 'applications' ? 'page' : undefined}>
        {t('applications')}
      </ButtonLink>
      <ButtonLink
        href="/applications/mail-replies"
        variant={active === 'mailReplies' ? 'light' : 'subtle'}
        leftSection={<IconMailQuestion size={16} />}
        rightSection={
          mailTotal > 0 ? (
            <Badge size="sm" color="orange" variant="filled" circle>
              {mailTotal}
            </Badge>
          ) : undefined
        }
        aria-current={active === 'mailReplies' ? 'page' : undefined}>
        {t('mailReplies')}
      </ButtonLink>
    </Group>
  );
}
