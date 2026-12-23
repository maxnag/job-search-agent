import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum, UIDeviceEnum, UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

import { testLogger } from '../../test/server-logger.mock';
import { rememberColorSchemeAction, rememberFiltersOpenAction, rememberSearchAction } from './ui-state.actions';

vi.mock('@/server/api/ui-state.a-p-i', () => ({
  uiStateAPI: { rememberSearch: vi.fn(), rememberColorScheme: vi.fn(), rememberFiltersOpen: vi.fn() }
}));

describe('ui-state actions', () => {
  beforeEach(() => {});

  afterEach(() => {
    vi.mocked(uiStateAPI.rememberSearch).mockReset();
    vi.mocked(uiStateAPI.rememberColorScheme).mockReset();
    vi.mocked(uiStateAPI.rememberFiltersOpen).mockReset();
    vi.restoreAllMocks();
  });

  it('remembers the query of a list, an empty one too', async () => {
    await rememberSearchAction(UIStatePageEnum.VACANCIES, 'stage=listed');
    await rememberSearchAction(UIStatePageEnum.RESUMES, '');

    expect(uiStateAPI.rememberSearch).toHaveBeenNthCalledWith(1, { page: '/vacancies', query: 'stage=listed' });
    expect(uiStateAPI.rememberSearch).toHaveBeenNthCalledWith(2, { page: '/resumes', query: '' });
  });

  it('remembers the color scheme and the filter panel', async () => {
    await rememberColorSchemeAction(UIColorSchemeEnum.DARK);
    await rememberFiltersOpenAction(UIFilterPanelEnum.APPLICATIONS, UIDeviceEnum.DESKTOP, false);

    expect(uiStateAPI.rememberColorScheme).toHaveBeenCalledWith({ color_scheme: 'dark' });
    expect(uiStateAPI.rememberFiltersOpen).toHaveBeenCalledWith({ panel: 'applications', device: 'desktop', opened: false });
  });

  it('sends nothing for a wrong choice', async () => {
    await rememberSearchAction('/companies/acme' as UIStatePageEnum, '');
    await rememberColorSchemeAction('sepia' as UIColorSchemeEnum);
    await rememberFiltersOpenAction(UIFilterPanelEnum.VACANCIES, 'tablet' as UIDeviceEnum, true);
    await rememberFiltersOpenAction('resumes' as UIFilterPanelEnum, UIDeviceEnum.PHONE, true);

    expect(uiStateAPI.rememberSearch).not.toHaveBeenCalled();
    expect(uiStateAPI.rememberColorScheme).not.toHaveBeenCalled();
    expect(uiStateAPI.rememberFiltersOpen).not.toHaveBeenCalled();
  });

  it('leaves a choice unremembered with a warning when the API fails', async () => {
    vi.mocked(uiStateAPI.rememberSearch).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    await expect(rememberSearchAction(UIStatePageEnum.VACANCIES, 'stage=listed')).resolves.toBeUndefined();
    expect(testLogger.warn).toHaveBeenCalledWith({ message: 'UI state not remembered', what: 'search', code: 'API_UNAVAILABLE' });
  });

  it('passes on a failure that is not of the API', async () => {
    vi.mocked(uiStateAPI.rememberColorScheme).mockRejectedValue(new Error('bug'));

    await expect(rememberColorSchemeAction(UIColorSchemeEnum.DARK)).rejects.toThrow('bug');
  });
});
