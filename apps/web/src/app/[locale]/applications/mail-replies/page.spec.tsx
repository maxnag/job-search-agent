import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationTabs } from '@/components/applications/application-tabs';
import { MailReplyList } from '@/components/applications/mail-reply-list';
import { ListHeader } from '@/components/list-header';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';

import MailRepliesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('@/server/api/mail-replies.a-p-i', () => ({ mailRepliesAPI: { list: vi.fn() } }));

/**
 * The props of the children of the page by their component
 *
 * @param {React.JSX.Element} element
 * @param {unknown} type
 *
 * @returns {Record<string, unknown> | undefined}
 */
function propsOf(element: React.JSX.Element, type: unknown): Record<string, unknown> | undefined {
  const children = (element.props as { children: React.JSX.Element[] }).children;

  return children.find(child => child.type === type)?.props as Record<string, unknown> | undefined;
}

describe('MailRepliesPage', () => {
  afterEach(() => {
    vi.mocked(mailRepliesAPI.list).mockReset();
  });

  it('names the tab', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Unmatched mail' });
  });

  it('shows the replies waiting, their number, and the tabs with the mail tab shown', async () => {
    const replies = [{ jobMailMessageId: 9 }] as unknown as Awaited<ReturnType<typeof mailRepliesAPI.list>>['mailReplies'];

    vi.mocked(mailRepliesAPI.list).mockResolvedValue({ total: 1, mailReplies: replies });

    const page = await MailRepliesPage();

    expect(propsOf(page, ListHeader)).toEqual({ title: 'Unmatched mail', subtitle: '1 reply waits for you' });
    expect(propsOf(page, ApplicationTabs)).toEqual({ active: 'mailReplies', mailTotal: 1 });
    expect(propsOf(page, MailReplyList)).toEqual({ replies });
  });
});
