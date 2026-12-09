import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewedKindEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { viewedAPI } from '@/server/api/viewed.a-p-i';

import { markViewedAction } from './actions';

vi.mock('@/server/api/viewed.a-p-i', () => ({ viewedAPI: { mark: vi.fn() } }));

describe('markViewedAction', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.mocked(viewedAPI.mark).mockReset();
    vi.restoreAllMocks();
  });

  it('marks the record and leaves the refresh to the live updates', async () => {
    await markViewedAction(ViewedKindEnum.VACANCY, '7');

    expect(viewedAPI.mark).toHaveBeenCalledWith({ kind: ViewedKindEnum.VACANCY, key: '7' });
  });

  it('sends nothing for a wrong record', async () => {
    await markViewedAction('nope' as ViewedKindEnum, '7');
    await markViewedAction(ViewedKindEnum.VACANCY, '');

    expect(viewedAPI.mark).not.toHaveBeenCalled();
  });

  it('leaves the record unmarked when the API fails', async () => {
    vi.mocked(viewedAPI.mark).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    await expect(markViewedAction(ViewedKindEnum.VACANCY, '7')).resolves.toBeUndefined();
  });

  it('passes another failure on', async () => {
    vi.mocked(viewedAPI.mark).mockRejectedValue(new Error('broken'));

    await expect(markViewedAction(ViewedKindEnum.VACANCY, '7')).rejects.toThrow('broken');
  });
});
