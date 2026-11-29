import { type Locator, type Page, errors } from 'playwright';

import type { ApplyFormFieldEnum } from '@job-agent/shared';

import type { IFormFillFile, IFormFillReport } from '../interfaces/form-filler.interface.js';

/**
 * Pause between the typed characters of a field with suggestions — the list is asked for as a person types
 *
 * @type {number}
 */
const TYPE_DELAY_MS = 60;

/**
 * Longest wait for a form page to go quiet — a page that keeps polling never does
 *
 * @type {number}
 */
const SETTLE_MAX_MS = 10000;

/**
 * Wait until the page stops loading, no longer than its limit. A form drawn on the server is taken over by its script
 * a moment later, and what was typed before that is wiped — the fields are filled in only after it
 *
 * @param {Page} page
 *
 * @returns {Promise<void>}
 */
export async function settle(page: Page): Promise<void> {
  try {
    await page.waitForLoadState('networkidle', { timeout: SETTLE_MAX_MS });
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) {
      throw error;
    }
  }
}

/**
 * Type a value into a text field that is on the page and visible; the field must keep a value — a phone field may
 * reformat it, a script that took the field over wipes it. Every field helper answers what became of the field:
 * true — filled in, false — not found or did not take the value, null — the resume has no value for it
 *
 * @param {Locator} field
 * @param {string | null} value
 *
 * @returns {Promise<boolean | null>}
 */
export async function fillText(field: Locator, value: string | null): Promise<boolean | null> {
  if (!value) {
    return null;
  }

  return attempt(async () => {
    const target = field.first();

    if (!(await target.isVisible())) {
      return false;
    }

    await target.fill(value);

    return (await target.inputValue()) !== '';
  });
}

/**
 * Attach a file to a file field — such a field is often hidden behind a button, so it only has to be on the page
 *
 * @param {Locator} field
 * @param {IFormFillFile} file
 *
 * @returns {Promise<boolean | null>}
 */
export async function attachFile(field: Locator, file: IFormFillFile): Promise<boolean | null> {
  return attempt(async () => {
    const target = field.first();

    if ((await target.count()) === 0) {
      return false;
    }

    await target.setInputFiles({ name: file.name, mimeType: file.mimeType, buffer: file.buffer });

    return true;
  });
}

/**
 * Type a value into a field with suggestions, as a person types, and pick the first suggestion — what the field held
 * before is cleared; no suggestion within the limit — the typed text stays, the field counts as not filled
 *
 * @param {Locator} field
 * @param {Locator} suggestions
 * @param {string | null} value
 * @param {number} timeoutMs
 *
 * @returns {Promise<boolean | null>}
 */
export async function selectSuggestion(
  field: Locator,
  suggestions: Locator,
  value: string | null,
  timeoutMs: number
): Promise<boolean | null> {
  if (!value) {
    return null;
  }

  return attempt(async () => {
    const target = field.first();

    if (!(await target.isVisible())) {
      return false;
    }

    await target.click();
    await target.fill('');
    await target.pressSequentially(value, { delay: TYPE_DELAY_MS });

    const first = suggestions.first();

    await first.waitFor({ state: 'visible', timeout: timeoutMs });
    await first.click();

    return true;
  });
}

/**
 * The report of a form from the results of its fields, in their order
 *
 * @param {ReadonlyArray<readonly [ApplyFormFieldEnum, boolean | null]>} results
 *
 * @returns {IFormFillReport}
 */
export function fillReport(results: ReadonlyArray<readonly [ApplyFormFieldEnum, boolean | null]>): IFormFillReport {
  return {
    filled: results.filter(([, result]) => result === true).map(([field]) => field),
    missing: results.filter(([, result]) => result === false).map(([field]) => field)
  };
}

/**
 * Run the work of one field; a field that did not answer in time is not filled, the other fields go on
 *
 * @param {() => Promise<boolean>} work
 *
 * @throws {Error} Any error but a timeout — the page is gone, the browser closed
 *
 * @returns {Promise<boolean>}
 */
async function attempt(work: () => Promise<boolean>): Promise<boolean> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof errors.TimeoutError) {
      return false;
    }

    throw error;
  }
}
