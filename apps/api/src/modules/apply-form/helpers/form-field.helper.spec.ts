import { errors } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ApplyFormFieldEnum } from '@job-agent/shared';

import { ApplyFormPagesHarness, FORM_INPUT, attachedFileName } from '../../../../test/apply-form-pages.harness.js';
import { attachFile, fillReport, fillText, selectSuggestion, settle } from './form-field.helper.js';

const URL = 'https://forms.example.com/apply';

const FORM = `<!doctype html><html><body>
<input id="name">
<input id="hidden" style="display: none">
<input id="wiping">
<input id="file" type="file">
<input id="city">
<div id="options"></div>
<script>
document.querySelector('#wiping').addEventListener('input', event => { event.target.value = ''; });
document.querySelector('#city').addEventListener('input', event => {
  document.querySelector('#options').innerHTML = event.target.value === 'Haifa' ? '<div class="option">Haifa, Israel</div>' : '';
  document.querySelector('.option')?.addEventListener('click', () => { event.target.value = 'Haifa, Israel'; });
});
</script>
</body></html>`;

const POLLING = `<!doctype html><html><body><script>setInterval(() => fetch('/poll'), 200);</script></body></html>`;

describe('form fields', { timeout: 30_000 }, () => {
  const harness = new ApplyFormPagesHarness();

  beforeAll(async () => {
    await harness.start();
  });

  afterAll(async () => {
    await harness.close();
  });

  describe('fillText', () => {
    it('types the value into a visible field', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(fillText(page.locator('#name'), 'Olena')).resolves.toBe(true);
      await expect(page.locator('#name').inputValue()).resolves.toBe('Olena');
    });

    it.each([
      ['a hidden field', '#hidden'],
      ['a field that is not on the page', '#absent'],
      ['a field whose script wipes the value', '#wiping']
    ])('does not fill %s', async (_case, selector) => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(fillText(page.locator(selector), 'Olena')).resolves.toBe(false);
    });

    it.each([null, ''])('leaves a field alone for the value %j', async value => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(fillText(page.locator('#name'), value)).resolves.toBeNull();
      await expect(page.locator('#name').inputValue()).resolves.toBe('');
    });

    it('fails when the page is gone', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await page.close();

      await expect(fillText(page.locator('#name'), 'Olena')).rejects.toThrow(/closed/);
    });
  });

  describe('attachFile', () => {
    it('attaches the file to a field', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(attachFile(page.locator('#file'), FORM_INPUT.resume)).resolves.toBe(true);
      await expect(attachedFileName(page.locator('#file'))).resolves.toBe('olena-kovalenko.pdf');
    });

    it('does not attach to a field that is not on the page', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(attachFile(page.locator('#absent'), FORM_INPUT.resume)).resolves.toBe(false);
    });
  });

  describe('selectSuggestion', () => {
    it('types the value and picks the first suggestion', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(selectSuggestion(page.locator('#city'), page.locator('.option'), 'Haifa', 2000)).resolves.toBe(true);
      await expect(page.locator('#city').inputValue()).resolves.toBe('Haifa, Israel');
    });

    it('does not fill a field that suggests nothing in time', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(selectSuggestion(page.locator('#city'), page.locator('.option'), 'Atlantis', 300)).resolves.toBe(false);
    });

    it('does not fill a hidden field', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(selectSuggestion(page.locator('#hidden'), page.locator('.option'), 'Haifa', 300)).resolves.toBe(false);
    });

    it.each([null, ''])('leaves a field alone for the value %j', async value => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await expect(selectSuggestion(page.locator('#city'), page.locator('.option'), value, 300)).resolves.toBeNull();
    });
  });

  describe('settle', () => {
    it('waits until the page stops loading', async () => {
      const page = await harness.open({ [URL]: FORM, 'https://forms.example.com/slow.js': '' }, URL);

      await expect(settle(page)).resolves.toBeUndefined();
    });

    it('gives up on a page that keeps polling, after its limit', { timeout: 20_000 }, async () => {
      const page = await harness.open({ [URL]: POLLING, 'https://forms.example.com/poll': '' }, URL);
      const started = Date.now();

      await expect(settle(page)).resolves.toBeUndefined();
      expect(Date.now() - started).toBeGreaterThanOrEqual(9000);
    });

    it('fails when the page is gone', async () => {
      const page = await harness.open({ [URL]: FORM }, URL);

      await page.close();

      await expect(settle(page)).rejects.not.toBeInstanceOf(errors.TimeoutError);
    });
  });
});

describe('fillReport', () => {
  it('sorts the fields by their result and keeps their order, leaving out the ones with no value', () => {
    expect(
      fillReport([
        [ApplyFormFieldEnum.EMAIL, true],
        [ApplyFormFieldEnum.PHONE, false],
        [ApplyFormFieldEnum.GITHUB, null],
        [ApplyFormFieldEnum.FIRST_NAME, true],
        [ApplyFormFieldEnum.CITY, false]
      ])
    ).toEqual({
      filled: [ApplyFormFieldEnum.EMAIL, ApplyFormFieldEnum.FIRST_NAME],
      missing: [ApplyFormFieldEnum.PHONE, ApplyFormFieldEnum.CITY]
    });
  });
});
