import { afterEach, describe, expect, it, vi } from 'vitest';

import { rememberColorSchemeAction } from '@/ui-state/ui-state.actions';

import { rememberedColorSchemeManager } from './remembered-color-scheme-manager';

vi.mock('@/ui-state/ui-state.actions', () => ({ rememberColorSchemeAction: vi.fn(async () => Promise.resolve()) }));

describe('rememberedColorSchemeManager', () => {
  afterEach(() => {
    vi.mocked(rememberColorSchemeAction).mockReset().mockResolvedValue(undefined);
    vi.restoreAllMocks();
  });

  it('starts from the scheme the server read, whatever the default of Mantine', () => {
    expect(rememberedColorSchemeManager('dark').get('light')).toBe('dark');
  });

  it('keeps a chosen scheme and sends it to be remembered', () => {
    const manager = rememberedColorSchemeManager('auto');

    manager.set('light');

    expect(manager.get('auto')).toBe('light');
    expect(rememberColorSchemeAction).toHaveBeenCalledWith('light');
  });

  it('keeps the chosen scheme in the tab with a warning when it is not remembered', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const manager = rememberedColorSchemeManager('auto');

    vi.mocked(rememberColorSchemeAction).mockRejectedValue(new Error('offline'));
    manager.set('dark');

    expect(manager.get('auto')).toBe('dark');
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith({ message: 'Color scheme not remembered', reason: 'offline' }));
  });

  it('goes back to auto on clear, sending nothing', () => {
    const manager = rememberedColorSchemeManager('dark');

    manager.clear();
    manager.subscribe(() => undefined);
    manager.unsubscribe();

    expect(manager.get('light')).toBe('auto');
    expect(rememberColorSchemeAction).not.toHaveBeenCalled();
  });
});
