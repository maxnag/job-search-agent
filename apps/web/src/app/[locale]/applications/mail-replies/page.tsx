import { Stack } from '@mantine/core';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ApplicationTabs } from '@/components/applications/application-tabs';
import { MailReplyList } from '@/components/applications/mail-reply-list';
import { ListHeader } from '@/components/list-header';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';

/**
 * Title of the browser tab
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.mailReplies');

  return { title: t('title') };
}

/**
 * Tab of the section applications: the replies about applications the agent could not tie to one, for the owner to
 * tie or set aside
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function MailRepliesPage(): Promise<React.JSX.Element> {
  const [t, list] = await Promise.all([getTranslations('pages.mailReplies'), mailRepliesAPI.list()]);

  return (
    <Stack gap="md">
      <ListHeader title={t('title')} subtitle={t('total', { total: list.total })} />
      <ApplicationTabs active="mailReplies" mailTotal={list.total} />
      <MailReplyList replies={list.mailReplies} />
    </Stack>
  );
}
