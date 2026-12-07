import { act, renderHook, waitFor } from '@testing-library/react';
import { startTransition } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VacancyActionKindEnum } from '@job-agent/shared';

import { recordAction } from '@/app/[locale]/vacancies/actions';

import { useVacancyAction } from './use-vacancy-action';

vi.mock('@/app/[locale]/vacancies/actions', () => ({ recordAction: vi.fn() }));

/**
 * A press as a button sends it
 *
 * @param {string} kind
 *
 * @returns {FormData}
 */
function press(kind: string): FormData {
  const form = new FormData();

  form.set('vacancy_id', '7');
  form.set('kind', kind);

  return form;
}

describe('useVacancyAction', () => {
  afterEach(() => {
    vi.mocked(recordAction).mockReset();
  });

  it('starts with the choice the page was rendered with', () => {
    const { result } = renderHook(() => useVacancyAction(VacancyActionKindEnum.INTERESTED));

    expect(result.current.optimistic).toBe('interested');
    expect(result.current.state).toEqual({ kind: 'interested', failed: false });
    expect(result.current.isPending).toBe(false);
  });

  it('sends the press to the Server Action and keeps its answer', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.SKIPPED, failed: false });

    const { result } = renderHook(() => useVacancyAction(null));

    act(() => startTransition(() => result.current.formAction(press('skipped'))));

    await waitFor(() => expect(result.current.state).toEqual({ kind: 'skipped', failed: false }));
    expect(vi.mocked(recordAction).mock.calls[0]?.[0]).toEqual({ kind: null, failed: false });
    expect(vi.mocked(recordAction).mock.calls[0]?.[1].get('kind')).toBe('skipped');
  });

  it('brings the stored choice back when the press failed', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.INTERESTED, failed: true });

    const { result } = renderHook(() => useVacancyAction(VacancyActionKindEnum.INTERESTED));

    act(() => startTransition(() => result.current.formAction(press('skipped'))));

    await waitFor(() => expect(result.current.state).toEqual({ kind: 'interested', failed: true }));
    expect(result.current.optimistic).toBe('interested');
  });
});
