import { afterEach, describe, expect, it, vi } from 'vitest';

import { type IUIState, UIColorSchemeEnum, UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

import { filterPanelFold, listUIState } from './ui-state.server';

vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const NOTHING: IUIState = { color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} };

/**
 * The state of the web with the remembered query of the vacancies
 *
 * @param {string} query
 *
 * @returns {IUIState}
 */
function rememberedVacancies(query: string): IUIState {
  return { ...NOTHING, searches: { [UIStatePageEnum.VACANCIES]: query } };
}

describe('listUIState', () => {
  afterEach(() => {
    vi.mocked(uiStateAPI.find).mockReset();
  });

  it('renders an address without a query with the remembered one, a key named twice as a list', async () => {
    vi.mocked(uiStateAPI.find).mockResolvedValue(rememberedVacancies('stage=listed&country=IL&country=UA&page=3'));

    await expect(listUIState(UIStatePageEnum.VACANCIES, {})).resolves.toEqual({
      state: rememberedVacancies('stage=listed&country=IL&country=UA&page=3'),
      query: { stage: 'listed', country: ['IL', 'UA'], page: '3' },
      remembered: 'stage=listed&country=IL&country=UA&page=3'
    });
  });

  it('keeps an empty value of the remembered query — an emptied filter', async () => {
    vi.mocked(uiStateAPI.find).mockResolvedValue(rememberedVacancies('country=&q=react'));

    await expect(listUIState(UIStatePageEnum.VACANCIES, {})).resolves.toMatchObject({ query: { country: '', q: 'react' } });
  });

  it('shows an address with a query as it is', async () => {
    vi.mocked(uiStateAPI.find).mockResolvedValue(rememberedVacancies('stage=listed'));

    await expect(listUIState(UIStatePageEnum.VACANCIES, { q: 'react' })).resolves.toMatchObject({
      query: { q: 'react' },
      remembered: undefined
    });
  });

  it.each([
    ['nothing was remembered', NOTHING],
    ['the reset was remembered', rememberedVacancies('')],
    ['only another list was remembered', { ...NOTHING, searches: { [UIStatePageEnum.APPLICATIONS]: 'status=offer' } }]
  ])('keeps the defaults when %s', async (_case, state) => {
    vi.mocked(uiStateAPI.find).mockResolvedValue(state);

    await expect(listUIState(UIStatePageEnum.VACANCIES, {})).resolves.toMatchObject({ query: {}, remembered: undefined });
  });
});

describe('filterPanelFold', () => {
  const REMEMBERED = { [UIFilterPanelEnum.VACANCIES]: { desktop: false, phone: true } };

  it.each([
    ['open on a computer with nothing remembered', {}, false, { device: 'desktop', opened: true }],
    ['folded on a phone with nothing remembered', {}, true, { device: 'phone', opened: false }],
    ['as the computer left it', REMEMBERED, false, { device: 'desktop', opened: false }],
    ['as the phone left it', REMEMBERED, true, { device: 'phone', opened: true }]
  ])('is %s', (_case, filtersOpen, phone, expected) => {
    expect(filterPanelFold({ ...NOTHING, filters_open: filtersOpen }, UIFilterPanelEnum.VACANCIES, phone)).toEqual({
      panel: 'vacancies',
      ...expected
    });
  });

  it('ignores the fold of another panel', () => {
    expect(filterPanelFold({ ...NOTHING, filters_open: REMEMBERED }, UIFilterPanelEnum.APPLICATIONS, false)).toEqual({
      panel: 'applications',
      device: 'desktop',
      opened: true
    });
  });
});
