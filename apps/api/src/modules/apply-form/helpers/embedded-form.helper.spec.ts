import { errors } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ATSKindEnum } from '@job-agent/shared';

import { ApplyFormPagesHarness } from '../../../../test/apply-form-pages.harness.js';
import { COMEET_FRAME_URL, GREENHOUSE_EMBED_URL, PLAIN_CAREER_PAGE, careerPage } from '../../../../test/apply-form-pages.js';
import { findEmbeddedForm } from './embedded-form.helper.js';

const CAREER_URL = 'https://careers.northwind.example/jobs/backend-developer';

describe('findEmbeddedForm', { timeout: 30_000 }, () => {
  const harness = new ApplyFormPagesHarness();

  beforeAll(async () => {
    await harness.start();
  });

  afterAll(async () => {
    await harness.close();
  });

  it.each([
    ['the Comeet form', careerPage(`${COMEET_FRAME_URL}?position=C2.D41`), ATSKindEnum.COMEET],
    ['the Greenhouse form by its frame id', careerPage('https://boards.example.com/form', 'grnhse_iframe'), ATSKindEnum.GREENHOUSE],
    ['the Greenhouse form by its address', careerPage(`${GREENHOUSE_EMBED_URL}?for=northwind&token=4012345`), ATSKindEnum.GREENHOUSE]
  ])('tells %s a career page embeds', async (_case, html, kind) => {
    const page = await harness.open({ [CAREER_URL]: html }, CAREER_URL);

    await expect(findEmbeddedForm(page, 5000)).resolves.toBe(kind);
  });

  it.each([
    ['no frame', PLAIN_CAREER_PAGE],
    ['a frame of another site', careerPage('https://video.example.com/embed/1')],
    ['a Comeet frame that is not a form', careerPage('https://www.comeet.co/jobs/fabrikam/A1.00B')]
  ])('times out on a career page with %s', async (_case, html) => {
    const page = await harness.open({ [CAREER_URL]: html }, CAREER_URL);

    await expect(findEmbeddedForm(page, 300)).rejects.toThrow(errors.TimeoutError);
  });
});
