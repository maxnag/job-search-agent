import { FOCUS_MESSAGE, OPEN_PANEL_COMMAND } from './panel.constants.js';

/**
 * Open the panel of a window; one already open gets the cursor back into its field. `open` is called before anything is
 * awaited — Chrome allows it only within the press
 *
 * @param {number} windowId
 *
 * @returns {Promise<void>}
 */
async function openPanel(windowId: number): Promise<void> {
  await chrome.sidePanel.open({ windowId });

  try {
    await chrome.runtime.sendMessage(FOCUS_MESSAGE);
  } catch {
    /** A panel just opened does not listen yet: it takes the cursor by itself */
  }
}

void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === OPEN_PANEL_COMMAND && tab) {
    void openPanel(tab.windowId);
  }
});
