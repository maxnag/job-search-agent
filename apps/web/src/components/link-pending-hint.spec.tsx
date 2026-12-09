import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { LinkPendingHint } from './link-pending-hint';

const status = vi.hoisted(() => ({ pending: false }));

vi.mock('next/link', () => ({ useLinkStatus: () => status }));

describe('LinkPendingHint', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    status.pending = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows nothing while no navigation runs', () => {
    renderWithProviders(<LinkPendingHint />);

    expect(document.querySelector('.mantine-Progress-root')).toBeNull();
  });

  it('shows the strip at the top of the window only once a navigation lasts past the pause', () => {
    status.pending = true;
    renderWithProviders(<LinkPendingHint />);

    act(() => {
      vi.advanceTimersByTime(99);
    });
    expect(document.querySelector('.mantine-Progress-root')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    const strip = document.querySelector<HTMLElement>('.mantine-Progress-root');

    expect(strip?.style.position).toBe('fixed');
    expect(strip?.getAttribute('aria-hidden')).toBe('true');
  });

  it('takes the strip away when the page arrives', () => {
    status.pending = true;
    const { rerender } = renderWithProviders(<LinkPendingHint />);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    status.pending = false;
    rerender(<LinkPendingHint />);

    expect(document.querySelector('.mantine-Progress-root')).toBeNull();
  });
});
