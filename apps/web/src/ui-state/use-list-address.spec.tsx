import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UIStatePageEnum } from '@job-agent/shared';

import { rememberSearchAction } from './ui-state.actions';
import { useListAddress } from './use-list-address';

const replace = vi.fn();
const order: string[] = [];

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace }), usePathname: () => '/vacancies' }));
vi.mock('./ui-state.actions', () => ({ rememberSearchAction: vi.fn() }));

describe('useListAddress', () => {
  afterEach(() => {
    replace.mockReset();
    vi.mocked(rememberSearchAction).mockReset();
    order.length = 0;
  });

  it('remembers the query of a list of the menu before the address changes', async () => {
    vi.mocked(rememberSearchAction).mockImplementation(async () => {
      order.push('remember');

      return Promise.resolve();
    });
    replace.mockImplementation(() => order.push('replace'));

    const { result } = renderHook(() => useListAddress(UIStatePageEnum.VACANCIES));

    act(() => result.current.open('stage=listed'));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/vacancies?stage=listed', { scroll: false }));
    expect(rememberSearchAction).toHaveBeenCalledWith('/vacancies', 'stage=listed');
    expect(order).toEqual(['remember', 'replace']);
  });

  it('remembers the reset and opens the list without a query', async () => {
    vi.mocked(rememberSearchAction).mockResolvedValue(undefined);

    const { result } = renderHook(() => useListAddress(UIStatePageEnum.VACANCIES));

    act(() => result.current.open(''));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/vacancies', { scroll: false }));
    expect(rememberSearchAction).toHaveBeenCalledWith('/vacancies', '');
  });

  it('remembers nothing for a list inside another page', async () => {
    const { result } = renderHook(() => useListAddress());

    act(() => result.current.open('verdict=fit'));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/vacancies?verdict=fit', { scroll: false }));
    expect(rememberSearchAction).not.toHaveBeenCalled();
  });
});
