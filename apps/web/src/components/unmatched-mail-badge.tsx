import { Badge } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import { APIClientError } from '@/server/a-p-i-client.error';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';

/**
 * Number of the replies that wait for the owner; 0 when the API does not answer — the state of the API is told by its
 * own badge
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<number>}
 */
async function waitingReplies(): Promise<number> {
  try {
    return (await mailRepliesAPI.count()).total;
  } catch (error) {
    if (error instanceof APIClientError) {
      return 0;
    }

    throw error;
  }
}

/**
 * Number of the replies about applications that wait for the owner, beside the section applications in the menu;
 * nothing when none waits
 *
 * @returns {Promise<React.JSX.Element | null>}
 */
export async function UnmatchedMailBadge(): Promise<React.JSX.Element | null> {
  const [total, t] = await Promise.all([waitingReplies(), getTranslations('nav')]);

  if (total === 0) {
    return null;
  }

  return (
    <Badge size="sm" color="orange" variant="filled" circle aria-label={t('unmatchedMail', { total })}>
      {total}
    </Badge>
  );
}
