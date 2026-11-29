import { errors } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ApplyFormFieldEnum } from '@job-agent/shared';

import { ApplyFormPagesHarness, FORM_INPUT, RESUME_BYTES, sha256, submitForm } from '../../../../test/apply-form-pages.harness.js';
import { LEVER_FORM, PLAIN_CAREER_PAGE } from '../../../../test/apply-form-pages.js';
import { LeverFormFiller } from './lever-form.filler.js';

const FORM_URL = 'https://jobs.lever.co/Contoso/1c2d3e4f/apply';

const PAGES = { [FORM_URL]: LEVER_FORM };

const TIMEOUT_MS = 10_000;

describe('LeverFormFiller', { timeout: 30_000 }, () => {
  const harness = new ApplyFormPagesHarness();
  const subjectUnderTest = new LeverFormFiller();

  beforeAll(async () => {
    await harness.start();
  });

  afterAll(async () => {
    await harness.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('attaches the resume first, types the contacts over what Lever read from it, and the form sends the resume byte for byte', async () => {
    const page = await harness.open(PAGES, FORM_URL);

    await expect(subjectUnderTest.fill(page, FORM_INPUT, TIMEOUT_MS)).resolves.toEqual({
      filled: [
        ApplyFormFieldEnum.RESUME,
        ApplyFormFieldEnum.FULL_NAME,
        ApplyFormFieldEnum.EMAIL,
        ApplyFormFieldEnum.PHONE,
        ApplyFormFieldEnum.CITY,
        ApplyFormFieldEnum.LINKEDIN,
        ApplyFormFieldEnum.GITHUB
      ],
      missing: []
    });

    await submitForm(page.locator('form'));

    const form = await harness.nextForm();
    const resume = form.files.resume;

    expect(form.fields).toEqual({
      name: 'Olena Kovalenko',
      email: 'olena@example.com',
      phone: '+972 50 123 4567',
      location: 'Haifa, Israel',
      'urls[LinkedIn]': 'https://www.linkedin.com/in/olena-example',
      'urls[GitHub]': 'https://github.com/olena-example',
      'urls[Portfolio]': ''
    });
    expect(resume?.name).toBe('olena-kovalenko.pdf');
    expect(sha256(resume?.bytes ?? Buffer.alloc(0))).toBe(sha256(RESUME_BYTES));
  });

  it('counts a city Lever suggests nothing for as not filled, and skips what the resume does not have', async () => {
    const page = await harness.open(PAGES, FORM_URL);

    await expect(subjectUnderTest.fill(page, { ...FORM_INPUT, city: 'Atlantis', github: null }, TIMEOUT_MS)).resolves.toMatchObject({
      missing: [ApplyFormFieldEnum.CITY]
    });
    await expect(page.locator('input[name="urls[GitHub]"]').inputValue()).resolves.toBe('');
  });

  it('times out on a page without the form', async () => {
    const page = await harness.open({ [FORM_URL]: PLAIN_CAREER_PAGE }, FORM_URL);

    await expect(subjectUnderTest.fill(page, FORM_INPUT, 300)).rejects.toThrow(errors.TimeoutError);
  });
});
