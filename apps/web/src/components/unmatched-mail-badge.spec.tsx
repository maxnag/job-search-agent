import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';

import { renderWithProviders } from '../../test/render';
import { UnmatchedMailBadge } from './unmatched-mail-badge';

vi.mock('next-intl/server', () => import('../../test/next-intl-server.mock'));
vi.mock('@/server/api/mail-replies.a-p-i', () => ({ mailRepliesAPI: { count: vi.fn() } }));

describe('UnmatchedMailBadge', () => {
  afterEach(() => {
    vi.mocked(mailRepliesAPI.count).mockReset();
  });

  it('shows the number of the replies waiting, named for a screen reader', async () => {
    vi.mocked(mailRepliesAPI.count).mockResolvedValue({ total: 2 });

    renderWithProviders((await UnmatchedMailBadge()) as React.JSX.Element);

    expect(screen.getByLabelText('2 replies wait for you').textContent).toBe('2');
  });

  it('shows nothing when no reply waits', async () => {
    vi.mocked(mailRepliesAPI.count).mockResolvedValue({ total: 0 });

    await expect(UnmatchedMailBadge()).resolves.toBeNull();
  });

  it('shows nothing when the API does not answer, and passes another failure on', async () => {
    vi.mocked(mailRepliesAPI.count).mockRejectedValueOnce(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    await expect(UnmatchedMailBadge()).resolves.toBeNull();

    vi.mocked(mailRepliesAPI.count).mockRejectedValueOnce(new TypeError('broken'));

    await expect(UnmatchedMailBadge()).rejects.toThrow('broken');
  });
});
