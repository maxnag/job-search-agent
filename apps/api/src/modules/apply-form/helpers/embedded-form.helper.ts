import type { Page } from 'playwright';

import { ATSKindEnum } from '@job-agent/shared';

/**
 * The frames a board embeds its application form in on the site of a company — Comeet, Greenhouse
 *
 * @type {ReadonlyArray<readonly [ATSKindEnum, string]>}
 */
const EMBEDDED_FORMS: ReadonlyArray<readonly [ATSKindEnum, string]> = [
  [ATSKindEnum.COMEET, 'iframe[src*="comeet.co/jobs/"][src*="/apply"]'],
  [ATSKindEnum.GREENHOUSE, 'iframe#grnhse_iframe, iframe[src*="greenhouse.io/embed/job_app"]']
];

/**
 * The board whose application form a career page embeds, once its frame appears on the page
 *
 * @param {Page} page
 * @param {number} timeoutMs
 *
 * @throws {Error} A Playwright `TimeoutError` if no known form appears within the limit
 *
 * @returns {Promise<ATSKindEnum>}
 */
export async function findEmbeddedForm(page: Page, timeoutMs: number): Promise<ATSKindEnum> {
  await page
    .locator(EMBEDDED_FORMS.map(([, selector]) => selector).join(', '))
    .first()
    .waitFor({ state: 'attached', timeout: timeoutMs });

  for (const [kind, selector] of EMBEDDED_FORMS) {
    if ((await page.locator(selector).count()) > 0) {
      return kind;
    }
  }

  throw new Error('APPLY_FORM_NOT_FOUND: the embedded form left the page');
}
