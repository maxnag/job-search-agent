import type { PASTED_TEXT_MAX_CHARS, PASTED_TITLE_MAX_CHARS } from '@job-agent/shared';

import { AnalysisError } from './analysis.error.js';
import { FOCUS_MESSAGE } from './panel.constants.js';
import type { IPastedPage } from './pasted-page.interface.js';
import { vacancyElements } from './vacancy.view.js';
import { analysePage } from './web.client.js';

/**
 * Shortest text worth sending; the API has a limit of its own
 *
 * @type {number}
 */
const TEXT_MIN_CHARS = 200;

/**
 * Longest text and title a request carries: the browser loads no module of a package, so the values are written here
 * and their types keep them equal to the ones of the package
 *
 * @type {object}
 */
const LIMITS: { readonly text: typeof PASTED_TEXT_MAX_CHARS; readonly title: typeof PASTED_TITLE_MAX_CHARS } = { text: 30_000, title: 300 };

/**
 * Address of a page a vacancy can be on
 *
 * @type {RegExp}
 */
const WEB_ADDRESS = /^https?:\/\//;

/**
 * An element of the panel by its id
 *
 * @param {string} id
 * @param {new () => TElement} type
 *
 * @template TElement
 *
 * @throws {Error} `PANEL_ELEMENT_MISSING` if `panel.html` has no such element
 *
 * @returns {TElement}
 */
function byId<TElement extends HTMLElement>(id: string, type: new () => TElement): TElement {
  const element = document.getElementById(id);

  if (!(element instanceof type)) {
    throw new Error(`PANEL_ELEMENT_MISSING: ${id}`);
  }

  return element;
}

const address = byId('address', HTMLParagraphElement);
const field = byId('text', HTMLTextAreaElement);
const status = byId('status', HTMLParagraphElement);
const errorBox = byId('error', HTMLElement);
const errorText = byId('error-text', HTMLParagraphElement);
const errorReference = byId('error-reference', HTMLParagraphElement);
const retry = byId('retry', HTMLButtonElement);
const result = byId('result', HTMLElement);

/** The page of the last paste, kept until it is analysed; sent again by the button */
let pending: IPastedPage | undefined;

/** A request runs: another paste waits for its end */
let isBusy = false;

/**
 * The tab the owner looks at in the window of the panel
 *
 * @returns {Promise<chrome.tabs.Tab | undefined>}
 */
async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  return tab;
}

/**
 * Show the address a paste would be stored by; while a paste is not analysed, its own address stays
 *
 * @returns {Promise<void>}
 */
async function showAddress(): Promise<void> {
  const tab = await activeTab();

  address.textContent = pending?.url ?? tab?.url ?? '';
}

/**
 * Show why the text was not analysed; the text stays in the field
 *
 * @param {string} message
 * @param {string} [requestId]
 *
 * @returns {void}
 */
function showError(message: string, requestId?: string): void {
  errorText.textContent = message;
  errorReference.textContent = requestId ? chrome.i18n.getMessage('reference', requestId) : '';
  retry.hidden = pending === undefined;
  errorBox.hidden = false;
}

/**
 * Send the page of the last paste and show its analysis; the field is emptied for the next vacancy
 *
 * @returns {Promise<void>}
 */
async function analyse(): Promise<void> {
  if (!pending || isBusy) {
    return;
  }

  isBusy = true;
  field.readOnly = true;
  errorBox.hidden = true;
  status.textContent = chrome.i18n.getMessage('reading');

  try {
    result.replaceChildren(...vacancyElements(await analysePage(pending)));
    result.hidden = false;
    pending = undefined;
    field.value = '';
  } catch (error) {
    const failure = error instanceof AnalysisError ? error : undefined;

    showError(chrome.i18n.getMessage(`error_${failure?.code}`) || chrome.i18n.getMessage('error_general'), failure?.requestId);
  } finally {
    isBusy = false;
    field.readOnly = false;
    status.textContent = '';
    field.focus();
    await showAddress();
  }
}

/**
 * Take a pasted text with the tab it was copied from and send it
 *
 * @param {string} text
 *
 * @returns {Promise<void>}
 */
async function takePaste(text: string): Promise<void> {
  field.value = text;
  result.hidden = true;
  errorBox.hidden = true;
  pending = undefined;

  if (text.trim().length < TEXT_MIN_CHARS) {
    showError(chrome.i18n.getMessage('error_VACANCY_TEXT_TOO_SHORT'));

    return;
  }

  const tab = await activeTab();

  if (!tab?.url || !WEB_ADDRESS.test(tab.url)) {
    showError(chrome.i18n.getMessage('noAddress'));

    return;
  }

  pending = { url: tab.url, pageTitle: (tab.title ?? '').slice(0, LIMITS.title), text: text.slice(0, LIMITS.text) };
  await showAddress();
  await analyse();
}

document.documentElement.lang = chrome.i18n.getUILanguage();
field.placeholder = chrome.i18n.getMessage('placeholder');
field.ariaLabel = field.placeholder;
retry.textContent = chrome.i18n.getMessage('retry');

document.addEventListener('paste', event => {
  event.preventDefault();

  if (!isBusy) {
    void takePaste(event.clipboardData?.getData('text/plain') ?? '');
  }
});
retry.addEventListener('click', () => void analyse());
window.addEventListener('focus', () => field.focus());
chrome.runtime.onMessage.addListener(message => {
  if (message === FOCUS_MESSAGE) {
    window.focus();
    field.focus();
  }
});
chrome.tabs.onActivated.addListener(() => void showAddress());
chrome.tabs.onUpdated.addListener((_tabId, change) => {
  if (change.url) {
    void showAddress();
  }
});

field.focus();
void showAddress();
