import { Injectable } from '@nestjs/common';
import { type Page, errors } from 'playwright';

import { ATSKindEnum, ApplyFormFieldEnum } from '@job-agent/shared';

import { attachFile, fillReport, fillText, selectSuggestion, settle } from '../helpers/form-field.helper.js';
import type { IFormFillInput, IFormFillReport, IFormFiller } from '../interfaces/form-filler.interface.js';

/**
 * How long Lever may read an attached resume — it fills the fields itself from it
 *
 * @type {number}
 */
const RESUME_PARSE_WAIT_MS = 8000;

/**
 * How long the location field may take to suggest places
 *
 * @type {number}
 */
const SUGGESTION_TIMEOUT_MS = 5000;

/**
 * The name field is filled in — the sign that Lever has read the resume
 *
 * @type {string}
 */
const NAME_FILLED = `document.querySelector('input[name="name"]')?.value !== ''`;

/**
 * Fills in the form page of a Lever posting. The resume goes first: Lever reads it and fills the fields itself, then
 * the contacts of the resume version are typed over its guesses. The location takes only a place it suggests
 */
@Injectable()
export class LeverFormFiller implements IFormFiller {
  /**
   * The system it serves
   *
   * @var {ATSKindEnum}
   */
  readonly kind = ATSKindEnum.LEVER;

  /**
   * Wait for the form, then fill it in
   *
   * @param {Page} page
   * @param {IFormFillInput} input
   * @param {number} timeoutMs
   *
   * @throws {Error} A Playwright `TimeoutError` if the form does not appear within the limit
   *
   * @returns {Promise<IFormFillReport>}
   */
  async fill(page: Page, input: IFormFillInput, timeoutMs: number): Promise<IFormFillReport> {
    const name = page.locator('input[name="name"]');

    await name.waitFor({ state: 'visible', timeout: timeoutMs });
    await settle(page);

    const resume = await attachFile(page.locator('input[name="resume"]'), input.resume);

    if (resume) {
      await this.waitForResumeRead(page);
    }

    return fillReport([
      [ApplyFormFieldEnum.RESUME, resume],
      [ApplyFormFieldEnum.FULL_NAME, await fillText(name, input.fullName)],
      [ApplyFormFieldEnum.EMAIL, await fillText(page.locator('input[name="email"]'), input.email)],
      [ApplyFormFieldEnum.PHONE, await fillText(page.locator('input[name="phone"]'), input.phone)],
      [
        ApplyFormFieldEnum.CITY,
        await selectSuggestion(
          page.locator('input[name="location"]'),
          page.locator('.dropdown-location'),
          input.city,
          SUGGESTION_TIMEOUT_MS
        )
      ],
      [ApplyFormFieldEnum.LINKEDIN, await fillText(page.locator('input[name="urls[LinkedIn]"]'), input.linkedin)],
      [ApplyFormFieldEnum.GITHUB, await fillText(page.locator('input[name="urls[GitHub]"]'), input.github)]
    ]);
  }

  /**
   * Wait until Lever has filled the name from the resume, no longer than its limit — a resume it cannot read leaves
   * the name empty
   *
   * @param {Page} page
   *
   * @returns {Promise<void>}
   */
  private async waitForResumeRead(page: Page): Promise<void> {
    try {
      await page.waitForFunction(NAME_FILLED, undefined, { timeout: RESUME_PARSE_WAIT_MS });
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) {
        throw error;
      }
    }
  }
}
