import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UIStatePageEnum } from '@job-agent/shared';

import { useListAddress } from '@/ui-state/use-list-address';

import { useListSearch } from './use-list-search';

const open = vi.fn();

vi.mock('@/ui-state/use-list-address', () => ({ useListAddress: vi.fn(() => ({ isPending: true, open })) }));

const toQuery = (search: { readonly page: number; readonly q?: string }): URLSearchParams =>
  new URLSearchParams(Object.entries(search).map(([key, value]) => [key, String(value)]));

describe('useListSearch', () => {
  afterEach(() => {
    open.mockReset();
  });

  it('opens the first page with the changed filters, through the address of the list', () => {
    const { result } = renderHook(() => useListSearch({ page: 3, q: 'old' }, toQuery, UIStatePageEnum.COMPANIES));

    act(() => result.current.update({ q: 'new' }));

    expect(useListAddress).toHaveBeenCalledWith('/companies');
    expect(open).toHaveBeenCalledWith('page=1&q=new');
    expect(result.current.isPending).toBe(true);
  });

  it('opens the page asked for when the page is the change', () => {
    const { result } = renderHook(() => useListSearch({ page: 1 }, toQuery));

    act(() => result.current.update({ page: 4 }));

    expect(useListAddress).toHaveBeenLastCalledWith(undefined);
    expect(open).toHaveBeenCalledWith('page=4');
  });
});
