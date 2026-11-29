import { Injectable } from '@nestjs/common';
import type { FrameLocator, Locator, Page } from 'playwright';

import { ATSKindEnum, ApplyFormFieldEnum } from '@job-agent/shared';

import { attachFile, fillReport, fillText, selectSuggestion, settle } from '../helpers/form-field.helper.js';
import type { IFormFillInput, IFormFillReport, IFormFiller } from '../interfaces/form-filler.interface.js';

/**
 * How long a field with suggestions may take to show them
 *
 * @type {number}
 */
const SUGGESTION_TIMEOUT_MS = 5000;

/**
 * Text fields a question of the company is answered in
 *
 * @type {string}
 */
const TEXT_INPUT = 'input[type="text"], input[type="url"]';

/**
 * The frame a career page of the company embeds the Greenhouse form in
 *
 * @type {string}
 */
const EMBED_FRAME = 'iframe#grnhse_iframe, iframe[src*="greenhouse.io/embed/job_app"]';

/**
 * Fills in the form at the bottom of a Greenhouse job page: the name, e-mail, phone with its country, city, resume by
 * their ids, the links by the label of the question the company added for them. The page is drawn on the server and
 * taken over by its script — the fields are filled in once it is quiet. The resume field gives way to the file name.
 * On a career page of the company the same form is inside the frame it embeds
 */
@Injectable()
export class GreenhouseFormFiller implements IFormFiller {
  /**
   * The system it serves
   *
   * @var {ATSKindEnum}
   */
  readonly kind = ATSKindEnum.GREENHOUSE;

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
    const root = await this.form(page);
    const firstName = root.locator('#first_name');

    await firstName.waitFor({ state: 'visible', timeout: timeoutMs });
    await settle(page);
    await firstName.scrollIntoViewIfNeeded();

    const suggestions = root.getByRole('option');

    return fillReport([
      [ApplyFormFieldEnum.FIRST_NAME, await fillText(firstName, input.firstName)],
      [ApplyFormFieldEnum.LAST_NAME, await fillText(root.locator('#last_name'), input.lastName)],
      [ApplyFormFieldEnum.EMAIL, await fillText(root.locator('#email'), input.email)],
      [ApplyFormFieldEnum.COUNTRY, await selectSuggestion(root.locator('#country'), suggestions, input.country, SUGGESTION_TIMEOUT_MS)],
      [ApplyFormFieldEnum.PHONE, await fillText(root.locator('#phone'), input.phone)],
      [
        ApplyFormFieldEnum.CITY,
        await selectSuggestion(root.locator('#candidate-location'), suggestions, input.city, SUGGESTION_TIMEOUT_MS)
      ],
      [ApplyFormFieldEnum.RESUME, await attachFile(root.locator('input#resume[type="file"]'), input.resume)],
      [ApplyFormFieldEnum.LINKEDIN, await fillText(this.question(root, /linkedin/i), input.linkedin)],
      [ApplyFormFieldEnum.GITHUB, await fillText(this.question(root, /github/i), input.github)]
    ]);
  }

  /**
   * Where the form is: the frame a career page embeds it in, or the job page of the board itself
   *
   * @param {Page} page
   *
   * @returns {Promise<Page | FrameLocator>}
   */
  private async form(page: Page): Promise<Page | FrameLocator> {
    const embed = page.locator(EMBED_FRAME).first();

    return (await embed.count()) > 0 ? embed.contentFrame() : page;
  }

  /**
   * The text field of a question of the company whose label matches
   *
   * @param {Page | FrameLocator} root
   * @param {RegExp} label
   *
   * @returns {Locator}
   */
  private question(root: Page | FrameLocator, label: RegExp): Locator {
    return root.getByLabel(label).and(root.locator(TEXT_INPUT));
  }
}
