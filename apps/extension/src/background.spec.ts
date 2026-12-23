import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chromeMock } from '../test/chrome.mock.js';
import { FOCUS_MESSAGE, OPEN_PANEL_COMMAND } from './panel.constants.js';

describe('background', () => {
  let chromeStub: ReturnType<typeof chromeMock>;

  beforeEach(async () => {
    chromeStub = chromeMock();
    vi.stubGlobal('chrome', chromeStub);
    vi.resetModules();
    await import('./background.js');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /**
   * Press a hotkey of the extension
   *
   * @param {string} command
   * @param {object} [tab]
   * @param {number} tab.windowId
   *
   * @returns {void}
   */
  function press(command: string, tab?: { windowId: number }): void {
    chromeStub.commands.onCommand.addListener.mock.calls[0]?.[0](command, tab);
  }

  it('opens the panel by a click on the icon', () => {
    expect(chromeStub.sidePanel.setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
  });

  it('opens the panel in the window of the press and asks an open one to take the cursor', async () => {
    chromeStub.runtime.sendMessage.mockRejectedValue(new Error('Receiving end does not exist'));
    press(OPEN_PANEL_COMMAND, { windowId: 3 });

    expect(chromeStub.sidePanel.open).toHaveBeenCalledWith({ windowId: 3 });
    await vi.waitFor(() => {
      expect(chromeStub.runtime.sendMessage).toHaveBeenCalledWith(FOCUS_MESSAGE);
    });
  });

  it('ignores another command and a press outside a tab', () => {
    press('another', { windowId: 3 });
    press(OPEN_PANEL_COMMAND);

    expect(chromeStub.sidePanel.open).not.toHaveBeenCalled();
  });
});
