import { Injectable } from '@nestjs/common';
import type { Page } from 'playwright';

import { ATSKindEnum, ApplyFormFieldEnum } from '@job-agent/shared';

import { attachFile, fillReport, fillText, settle } from '../helpers/form-field.helper.js';
import type { IFormFillInput, IFormFillLimits, IFormFillReport, IFormFiller } from '../interfaces/form-filler.interface.js';

/**
 * The frame of the application form — Comeet loads it under the description, with a token the page gives it
 *
 * @type {string}
 */
const FORM_FRAME = 'iframe[src*="/apply"]';

/**
 * The button of the position page the form frame is loaded by
 *
 * @type {RegExp}
 */
const APPLY_BUTTON = /apply for this job/i;

/**
 * Fills in the form of a Comeet position, inside its frame: the page of the position on Comeet loads the frame when
 * its apply button is pressed — pressing it only opens the form; a career page of the company embeds the frame at
 * once. The form has no LinkedIn field; its personal site is left to the owner
 */
@Injectable()
export class ComeetFormFiller implements IFormFiller {
  /**
   * The system it serves
   *
   * @var {ATSKindEnum}
   */
  readonly kind = ATSKindEnum.COMEET;

  /**
   * Open the form, wait for its frame, then fill it in
   *
   * @param {Page} page
   * @param {IFormFillInput} input
   * @param {IFormFillLimits} limits
   *
   * @throws {Error} A Playwright `TimeoutError` if the form does not appear within the limit
   *
   * @returns {Promise<IFormFillReport>}
   */
  async fill(page: Page, input: IFormFillInput, limits: IFormFillLimits): Promise<IFormFillReport> {
    const deadline = Date.now() + limits.formMs;
    const button = page.getByRole('button', { name: APPLY_BUTTON }).first();
    const frame = page.locator(FORM_FRAME).first();

    await frame.or(button).first().waitFor({ state: 'attached', timeout: limits.formMs });
    await settle(page, limits.settleMs);

    if ((await frame.count()) === 0) {
      await button.click();
    }

    await frame.waitFor({ state: 'attached', timeout: remaining(deadline) });
    await frame.scrollIntoViewIfNeeded({ timeout: remaining(deadline) });

    const form = frame.contentFrame();
    const firstName = form.locator('input[name="firstName"]');

    await firstName.waitFor({ state: 'visible', timeout: remaining(deadline) });

    return fillReport([
      [ApplyFormFieldEnum.FIRST_NAME, await fillText(firstName, input.firstName)],
      [ApplyFormFieldEnum.LAST_NAME, await fillText(form.locator('input[name="lastName"]'), input.lastName)],
      [ApplyFormFieldEnum.EMAIL, await fillText(form.locator('input[name="email"]'), input.email)],
      [ApplyFormFieldEnum.PHONE, await fillText(form.locator('input[name="phone"]'), input.phone)],
      [ApplyFormFieldEnum.RESUME, await attachFile(form.locator('input[name="cv"]'), input.resume)]
    ]);
  }
}

/**
 * What is left of a limit, at least a millisecond — Playwright reads 0 as no limit
 *
 * @param {number} deadline
 *
 * @returns {number}
 */
function remaining(deadline: number): number {
  return Math.max(deadline - Date.now(), 1);
}
