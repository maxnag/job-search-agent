import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum, UIDeviceEnum, UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { testLogger } from '../../../test/server-logger.mock';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { uiStateAPI } from './ui-state.a-p-i';

vi.mock('next/server', () => ({ connection: vi.fn(async () => Promise.resolve()) }));

describe('uiStateAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it('reads everything remembered', async () => {
    const state = {
      color_scheme: 'dark',
      filters_open: { vacancies: { phone: false }, company: { desktop: true } },
      searches: { '/vacancies': 'stage=listed' }
    };

    fetchMock.mockResolvedValue(Response.json(state));

    await expect(uiStateAPI.find()).resolves.toEqual(state);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/ui-state'));
  });

  it.each([
    ['the API does not answer', async () => Promise.reject(new TypeError('fetch failed'))],
    ['the API answers in another shape', async () => Promise.resolve(Response.json({ color_scheme: 'sepia' }))]
  ])('gives nothing remembered with a warning when %s', async (_case, answer) => {
    fetchMock.mockImplementation(answer);

    await expect(uiStateAPI.find()).resolves.toEqual({ color_scheme: 'auto', filters_open: {}, searches: {} });
    expect(testLogger.warn).toHaveBeenCalledWith(expect.objectContaining({ message: 'UI state not read' }));
  });

  it.each([
    [
      'the query of a list',
      async () => uiStateAPI.rememberSearch({ page: UIStatePageEnum.VACANCIES, query: 'stage=listed' }),
      '/api/ui-state/search',
      '{"page":"/vacancies","query":"stage=listed"}'
    ],
    [
      'the color scheme',
      async () => uiStateAPI.rememberColorScheme({ color_scheme: UIColorSchemeEnum.DARK }),
      '/api/ui-state/color-scheme',
      '{"color_scheme":"dark"}'
    ],
    [
      'the filter panel',
      async () => uiStateAPI.rememberFiltersOpen({ panel: UIFilterPanelEnum.COMPANY, device: UIDeviceEnum.PHONE, opened: true }),
      '/api/ui-state/filters-open',
      '{"panel":"company","device":"phone","opened":true}'
    ]
  ])('puts %s', async (_case, send, path, body) => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await send();

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL(`http://127.0.0.1:3000${path}`));
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(body);
  });

  it('answers API_ERROR when the API refuses a choice', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 400 }));

    await expect(uiStateAPI.rememberColorScheme({ color_scheme: UIColorSchemeEnum.DARK })).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR
    });
  });
});
