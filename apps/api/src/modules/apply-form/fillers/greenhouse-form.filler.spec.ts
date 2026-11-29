import { errors } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ApplyFormFieldEnum } from '@job-agent/shared';

import {
  ApplyFormPagesHarness,
  FORM_INPUT,
  RESUME_BYTES,
  TEST_LIMITS,
  sha256,
  submitForm
} from '../../../../test/apply-form-pages.harness.js';
import {
  GREENHOUSE_APP_SCRIPT,
  GREENHOUSE_EMBED_URL,
  PLAIN_CAREER_PAGE,
  careerPage,
  greenhouseForm
} from '../../../../test/apply-form-pages.js';
import { GreenhouseFormFiller } from './greenhouse-form.filler.js';

const POSTING_URL = 'https://job-boards.greenhouse.io/northwind/jobs/4012345';

const CAREER_URL = 'https://careers.northwind.example/jobs/backend-developer';

const APP_SCRIPTS = {
  'https://job-boards.greenhouse.io/app.js': GREENHOUSE_APP_SCRIPT
};

const APP_DELAYS_MS = { 'https://job-boards.greenhouse.io/app.js': 300 };

describe('GreenhouseFormFiller', { timeout: 15_000 }, () => {
  const harness = new ApplyFormPagesHarness();
  const subjectUnderTest = new GreenhouseFormFiller();

  beforeAll(async () => {
    await harness.start();
  });

  afterAll(async () => {
    await harness.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('fills in the form once its script took it over, and the form sends the resume byte for byte', async () => {
    const page = await harness.open(
      { 'https://job-boards.greenhouse.io/northwind/jobs/4012345': greenhouseForm(), ...APP_SCRIPTS },
      POSTING_URL,
      APP_DELAYS_MS
    );

    await expect(subjectUnderTest.fill(page, FORM_INPUT, TEST_LIMITS)).resolves.toEqual({
      filled: [
        ApplyFormFieldEnum.FIRST_NAME,
        ApplyFormFieldEnum.LAST_NAME,
        ApplyFormFieldEnum.EMAIL,
        ApplyFormFieldEnum.COUNTRY,
        ApplyFormFieldEnum.PHONE,
        ApplyFormFieldEnum.CITY,
        ApplyFormFieldEnum.RESUME,
        ApplyFormFieldEnum.LINKEDIN,
        ApplyFormFieldEnum.GITHUB
      ],
      missing: []
    });

    await submitForm(page.locator('form'));

    const form = await harness.nextForm();
    const resume = form.files.resume;

    expect(form.fields).toEqual({
      first_name: 'Olena',
      last_name: 'Kovalenko',
      email: 'olena@example.com',
      country: 'Israel',
      phone: '+972 50 123 4567',
      location: 'Haifa, Haifa District, Israel',
      linkedin: 'https://www.linkedin.com/in/olena-example',
      github: 'https://github.com/olena-example',
      website: ''
    });
    expect(resume?.name).toBe('olena-kovalenko.pdf');
    expect(resume?.type).toBe('application/pdf');
    expect(sha256(resume?.bytes ?? Buffer.alloc(0))).toBe(sha256(RESUME_BYTES));
  });

  it('fills in the form embedded in a career page', async () => {
    const page = await harness.open(
      {
        [CAREER_URL]: careerPage(`${GREENHOUSE_EMBED_URL}?for=northwind&token=4012345`, 'grnhse_iframe'),
        [GREENHOUSE_EMBED_URL]: greenhouseForm(),
        ...APP_SCRIPTS
      },
      CAREER_URL,
      APP_DELAYS_MS
    );

    const report = await subjectUnderTest.fill(page, FORM_INPUT, TEST_LIMITS);

    expect(report.missing).toEqual([]);
    await expect(page.frameLocator('#grnhse_iframe').locator('#email').inputValue()).resolves.toBe('olena@example.com');
  });

  it('reports the question the form does not ask and skips the fields the resume has no value for', async () => {
    const page = await harness.open(
      { 'https://job-boards.greenhouse.io/northwind/jobs/4012345': greenhouseForm({ github: false }) },
      POSTING_URL
    );

    await expect(subjectUnderTest.fill(page, { ...FORM_INPUT, linkedin: null, phone: null, country: null }, TEST_LIMITS)).resolves.toEqual({
      filled: [
        ApplyFormFieldEnum.FIRST_NAME,
        ApplyFormFieldEnum.LAST_NAME,
        ApplyFormFieldEnum.EMAIL,
        ApplyFormFieldEnum.CITY,
        ApplyFormFieldEnum.RESUME
      ],
      missing: [ApplyFormFieldEnum.GITHUB]
    });
    await expect(page.locator('#question_1').inputValue()).resolves.toBe('');
  });

  it('counts a city the form suggests nothing for as not filled', async () => {
    const page = await harness.open({ 'https://job-boards.greenhouse.io/northwind/jobs/4012345': greenhouseForm() }, POSTING_URL);

    const report = await subjectUnderTest.fill(page, { ...FORM_INPUT, city: 'Atlantis' }, TEST_LIMITS);

    expect(report.missing).toEqual([ApplyFormFieldEnum.CITY]);
  });

  it('times out on a page without the form', async () => {
    const page = await harness.open({ [CAREER_URL]: PLAIN_CAREER_PAGE }, CAREER_URL);

    await expect(subjectUnderTest.fill(page, FORM_INPUT, { ...TEST_LIMITS, formMs: 300 })).rejects.toThrow(errors.TimeoutError);
  });
});
