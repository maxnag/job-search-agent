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
import { COMEET_FORM, COMEET_FRAME_URL, COMEET_POSITION, PLAIN_CAREER_PAGE, careerPage } from '../../../../test/apply-form-pages.js';
import { ComeetFormFiller } from './comeet-form.filler.js';

const POSITION_URL = 'https://www.comeet.com/jobs/fabrikam/A1.00B/position/C2.D41';

const CAREER_URL = 'https://careers.fabrikam.example/jobs/backend-developer';

const FILLED = [
  ApplyFormFieldEnum.FIRST_NAME,
  ApplyFormFieldEnum.LAST_NAME,
  ApplyFormFieldEnum.EMAIL,
  ApplyFormFieldEnum.PHONE,
  ApplyFormFieldEnum.RESUME
];

describe('ComeetFormFiller', { timeout: 15_000 }, () => {
  const harness = new ApplyFormPagesHarness();
  const subjectUnderTest = new ComeetFormFiller();

  beforeAll(async () => {
    await harness.start();
  });

  afterAll(async () => {
    await harness.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('opens the form with "Apply for this job", fills it in, and the form sends the resume byte for byte', async () => {
    const page = await harness.open({ [POSITION_URL]: COMEET_POSITION, [COMEET_FRAME_URL]: COMEET_FORM }, POSITION_URL);

    await expect(subjectUnderTest.fill(page, FORM_INPUT, TEST_LIMITS)).resolves.toEqual({ filled: FILLED, missing: [] });

    await submitForm(page.frameLocator('iframe').locator('form'));

    const form = await harness.nextForm();
    const resume = form.files.cv;

    expect(form.fields).toEqual({
      firstName: 'Olena',
      lastName: 'Kovalenko',
      email: 'olena@example.com',
      phone: '+972 50 123 4567',
      website: ''
    });
    expect(resume?.name).toBe('olena-kovalenko.pdf');
    expect(sha256(resume?.bytes ?? Buffer.alloc(0))).toBe(sha256(RESUME_BYTES));
  });

  it('fills in the form a career page embeds, with no button to press', async () => {
    const page = await harness.open(
      { [CAREER_URL]: careerPage(`${COMEET_FRAME_URL}?position=C2.D41`), [COMEET_FRAME_URL]: COMEET_FORM },
      CAREER_URL
    );

    await expect(subjectUnderTest.fill(page, { ...FORM_INPUT, phone: null }, TEST_LIMITS)).resolves.toEqual({
      filled: FILLED.filter(field => field !== ApplyFormFieldEnum.PHONE),
      missing: []
    });
  });

  it('times out on a page with neither the form nor the button', async () => {
    const page = await harness.open({ [CAREER_URL]: PLAIN_CAREER_PAGE }, CAREER_URL);

    await expect(subjectUnderTest.fill(page, FORM_INPUT, { ...TEST_LIMITS, formMs: 300 })).rejects.toThrow(errors.TimeoutError);
  });
});
