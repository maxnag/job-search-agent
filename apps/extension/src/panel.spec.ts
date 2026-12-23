import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IPastedVacancyAnswer } from '@job-agent/shared';

import { chromeMock } from '../test/chrome.mock.js';
import { VACANCY } from '../test/pasted-vacancy.fixture.js';
import type { AnalysisError as AnalysisErrorType } from './analysis.error.js';
import { FOCUS_MESSAGE } from './panel.constants.js';
import type { IPastedPage } from './pasted-page.interface.js';

const { analysePage } = vi.hoisted(() => ({ analysePage: vi.fn<(page: IPastedPage) => Promise<IPastedVacancyAnswer>>() }));

vi.mock('./web.client.js', () => ({ analysePage, vacancyCardURL: (id: number) => `/vacancies/${id}` }));

const PANEL = readFileSync(join(import.meta.dirname, '../static/panel.html'), 'utf8');
const TEXT = 'Northwind is hiring a data engineer. '.repeat(10);
const TAB = { url: 'https://jobs.board.example/8', title: 'Data Engineer' };

/**
 * An element of the panel by its id
 *
 * @param {string} id
 *
 * @returns {HTMLElement}
 */
function element(id: string): HTMLElement {
  const found = document.getElementById(id);

  if (!found) {
    throw new Error(`No element ${id}`);
  }

  return found;
}

/**
 * Paste a text into the panel
 *
 * @param {string} text
 *
 * @returns {void}
 */
function paste(text: string): void {
  const event = new Event('paste', { bubbles: true, cancelable: true });

  Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
  document.dispatchEvent(event);
}

describe('panel', () => {
  let chromeStub: ReturnType<typeof chromeMock>;
  let listeners: AbortController;
  let AnalysisError: typeof AnalysisErrorType;

  beforeEach(async () => {
    listeners = new AbortController();

    const listen = document.addEventListener.bind(document);

    vi.spyOn(document, 'addEventListener').mockImplementation((type: string, listener: EventListenerOrEventListenerObject) => {
      listen(type, listener, { signal: listeners.signal });
    });
    document.body.innerHTML = new DOMParser().parseFromString(PANEL, 'text/html').body.innerHTML;
    chromeStub = chromeMock();
    chromeStub.tabs.query.mockResolvedValue([TAB]);
    vi.stubGlobal('chrome', chromeStub);
    vi.resetModules();
    ({ AnalysisError } = await import('./analysis.error.js'));
    await import('./panel.js');
  });

  afterEach(() => {
    listeners.abort();
    analysePage.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('waits for a paste with the cursor in the field and the address of the tab above it', async () => {
    expect(document.activeElement).toBe(element('text'));
    await vi.waitFor(() => {
      expect(element('address').textContent).toBe(TAB.url);
    });
  });

  it('sends a paste with its tab at once, shows the analysis and empties the field', async () => {
    analysePage.mockResolvedValue(VACANCY);
    paste(TEXT);

    await vi.waitFor(() => {
      expect(element('result').hidden).toBe(false);
    });
    expect(analysePage).toHaveBeenCalledWith({ url: TAB.url, pageTitle: TAB.title, text: TEXT });
    expect(element('result').textContent).toContain('Data Engineer');
    expect((element('text') as HTMLTextAreaElement).value).toBe('');
  });

  it('cuts a long text and title to what the web takes', async () => {
    chromeStub.tabs.query.mockResolvedValue([{ ...TAB, title: 'a'.repeat(400) }]);
    analysePage.mockResolvedValue(VACANCY);
    paste('a'.repeat(40_000));

    await vi.waitFor(() => {
      expect(analysePage).toHaveBeenCalled();
    });

    const page = analysePage.mock.calls[0]?.[0];

    expect([page?.pageTitle.length, page?.text.length]).toEqual([300, 30_000]);
  });

  it('keeps the text after a failure and sends the same page again by the button, whatever tab is open', async () => {
    analysePage.mockRejectedValueOnce(new AnalysisError('API_UNAVAILABLE', 'r-1')).mockResolvedValueOnce(VACANCY);
    paste(TEXT);

    await vi.waitFor(() => {
      expect(element('error').hidden).toBe(false);
    });
    expect(element('error-text').textContent).toBe('The API is not running: start the project and try again');
    expect(element('error-reference').textContent).toBe('Request id: r-1');
    expect((element('text') as HTMLTextAreaElement).value).toBe(TEXT);

    await vi.waitFor(() => {
      expect((element('text') as HTMLTextAreaElement).readOnly).toBe(false);
    });
    chromeStub.tabs.query.mockResolvedValue([{ url: 'https://other.example', title: 'Other' }]);
    element('retry').click();

    await vi.waitFor(() => {
      expect(element('result').hidden).toBe(false);
    });
    expect(analysePage.mock.calls[1]).toEqual(analysePage.mock.calls[0]);
    expect(element('error').hidden).toBe(true);
  });

  it('gives a failure without a known code the general message', async () => {
    analysePage.mockRejectedValue(new AnalysisError('SOMETHING_NEW'));
    paste(TEXT);

    await vi.waitFor(() => {
      expect(element('error-text').textContent).toBe('The vacancy was not analysed');
    });
  });

  it('ignores a second paste while the first is read', async () => {
    analysePage.mockReturnValue(new Promise(() => undefined));
    paste(TEXT);
    await vi.waitFor(() => {
      expect(element('status').textContent).toBe('Reading the vacancy…');
    });
    paste(TEXT);

    expect(analysePage).toHaveBeenCalledTimes(1);
  });

  it('sends neither a short text nor one of a tab without a web address', async () => {
    paste('short');
    expect(element('error-text').textContent).toBe('The text is too short: copy the whole page');
    expect(element('retry').hidden).toBe(true);

    chromeStub.tabs.query.mockResolvedValue([{ url: 'chrome://extensions', title: 'Extensions' }]);
    paste(TEXT);
    await vi.waitFor(() => {
      expect(element('error-text').textContent).toBe('Open the page of a vacancy in the tab first');
    });
    expect(analysePage).not.toHaveBeenCalled();
  });

  it('takes the cursor back when the hotkey is pressed over an open panel', () => {
    vi.spyOn(window, 'focus').mockImplementation(() => undefined);
    element('text').blur();
    chromeStub.runtime.onMessage.addListener.mock.calls[0]?.[0](FOCUS_MESSAGE);

    expect(document.activeElement).toBe(element('text'));
  });

  it('follows the address of the open tab', async () => {
    chromeStub.tabs.query.mockResolvedValue([{ url: 'https://jobs.board.example/9' }]);
    chromeStub.tabs.onUpdated.addListener.mock.calls[0]?.[0](1, { url: 'https://jobs.board.example/9' });

    await vi.waitFor(() => {
      expect(element('address').textContent).toBe('https://jobs.board.example/9');
    });
  });
});
