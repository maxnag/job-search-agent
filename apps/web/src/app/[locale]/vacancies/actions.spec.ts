import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ApplicationChannelEnum, ApplyFormFieldEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { ApplyFormErrorEnum } from '@/vacancies/apply-form-error.enum';

import { TEST_REQUEST_ID } from '../../../../test/server-logger.mock';
import { fillApplyFormAction, recordAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { recordAction: vi.fn(), fillApplyForm: vi.fn() } }));

/**
 * The form of a press
 *
 * @param {Record<string, string>} fields
 *
 * @returns {FormData}
 */
function press(fields: Record<string, string>): FormData {
  const form = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    form.set(name, value);
  }

  return form;
}

describe('recordAction', () => {
  const BEFORE = { kind: VacancyActionKindEnum.SKIPPED, failed: false };

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(vacanciesAPI.recordAction).mockReset();
    vi.mocked(revalidatePath).mockReset();
  });

  it('sends the press to the API and renders the vacancies anew with the stored choice', async () => {
    vi.mocked(vacanciesAPI.recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, recorded: true, applicationId: 12 });

    await expect(recordAction(BEFORE, press({ vacancy_id: '7', kind: 'applied' }))).resolves.toEqual({
      kind: VacancyActionKindEnum.APPLIED,
      failed: false
    });
    expect(vacanciesAPI.recordAction).toHaveBeenCalledWith(7, {
      kind: VacancyActionKindEnum.APPLIED,
      channel: undefined,
      profileId: undefined
    });
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/vacancies', 'layout');
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/applications', 'layout');
  });

  it('sends applied with the channel and the profile of the window; empty fields are not told', async () => {
    vi.mocked(vacanciesAPI.recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, recorded: true, applicationId: 12 });

    await recordAction(BEFORE, press({ vacancy_id: '7', kind: 'applied', channel: 'email', profile_id: '2' }));
    await recordAction(BEFORE, press({ vacancy_id: '7', kind: 'applied', channel: '', profile_id: '' }));

    expect(vacanciesAPI.recordAction).toHaveBeenNthCalledWith(1, 7, {
      kind: VacancyActionKindEnum.APPLIED,
      channel: ApplicationChannelEnum.EMAIL,
      profileId: 2
    });
    expect(vacanciesAPI.recordAction).toHaveBeenNthCalledWith(2, 7, {
      kind: VacancyActionKindEnum.APPLIED,
      channel: undefined,
      profileId: undefined
    });
  });

  it('keeps the choice as it was and says so with the request id when the API fails', async () => {
    vi.mocked(vacanciesAPI.recordAction).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    await expect(recordAction(BEFORE, press({ vacancy_id: '7', kind: 'applied' }))).resolves.toEqual({
      ...BEFORE,
      failed: true,
      requestId: TEST_REQUEST_ID
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown choice', { vacancy_id: '7', kind: 'maybe' }],
    ['a vacancy that is no number', { vacancy_id: 'seven', kind: 'applied' }],
    ['an unknown channel', { vacancy_id: '7', kind: 'applied', channel: 'ats' }],
    ['a profile that is no number', { vacancy_id: '7', kind: 'applied', profile_id: 'lead' }]
  ])('sends nothing for %s', async (_case, fields) => {
    await expect(recordAction(BEFORE, press(fields))).resolves.toEqual({ ...BEFORE, failed: true });
    expect(vacanciesAPI.recordAction).not.toHaveBeenCalled();
  });

  it('does not swallow an error that is not about the API', async () => {
    vi.mocked(vacanciesAPI.recordAction).mockRejectedValue(new RangeError('bug'));

    await expect(recordAction(BEFORE, press({ vacancy_id: '7', kind: 'applied' }))).rejects.toThrow(RangeError);
  });
});

describe('fillApplyFormAction', () => {
  const BEFORE = { answer: null, error: null };

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(vacanciesAPI.fillApplyForm).mockReset();
  });

  it('asks the API to fill in the form and gives its report', async () => {
    const answer = { ats: ATSKindEnum.COMEET, filled: [ApplyFormFieldEnum.EMAIL], missing: [] };

    vi.mocked(vacanciesAPI.fillApplyForm).mockResolvedValue(answer);

    await expect(fillApplyFormAction(BEFORE, press({ vacancy_id: '7', profile_id: '3' }))).resolves.toEqual({ answer, error: null });
    expect(vacanciesAPI.fillApplyForm).toHaveBeenCalledWith(7, 3);
  });

  it.each([
    ['no profile', { vacancy_id: '7' }],
    ['a vacancy id that is not a number', { vacancy_id: 'seven', profile_id: '3' }]
  ])('fails a request with %s without asking the API', async (_case, fields) => {
    await expect(fillApplyFormAction(BEFORE, press(fields))).resolves.toEqual({ answer: null, error: ApplyFormErrorEnum.FAILED });
    expect(vacanciesAPI.fillApplyForm).not.toHaveBeenCalled();
  });

  it.each([
    ['APPLY_BROWSER_DISABLED', APIErrorCodeEnum.API_ERROR, ApplyFormErrorEnum.DISABLED],
    ['APPLY_FORM_UNSUPPORTED', APIErrorCodeEnum.API_ERROR, ApplyFormErrorEnum.UNSUPPORTED],
    ['APPLY_NO_CONTACTS', APIErrorCodeEnum.API_ERROR, ApplyFormErrorEnum.NO_CONTACTS],
    ['APPLY_BROWSER_FAILED', APIErrorCodeEnum.API_ERROR, ApplyFormErrorEnum.BROWSER_FAILED],
    ['APPLY_FORM_NOT_FOUND', APIErrorCodeEnum.API_ERROR, ApplyFormErrorEnum.FORM_NOT_FOUND],
    ['APPLY_RESUME_NOT_FOUND', APIErrorCodeEnum.API_NOT_FOUND, ApplyFormErrorEnum.NO_RESUME],
    ['VACANCY_NOT_FOUND', APIErrorCodeEnum.API_NOT_FOUND, ApplyFormErrorEnum.NO_RESUME],
    ['SOMETHING_ELSE', APIErrorCodeEnum.API_ERROR, ApplyFormErrorEnum.FAILED],
    [undefined, APIErrorCodeEnum.API_TIMEOUT, ApplyFormErrorEnum.FAILED]
  ])('tells the refusal %s (%s) as %s', async (apiCode, code, error) => {
    vi.mocked(vacanciesAPI.fillApplyForm).mockRejectedValue(new APIClientError(code, 'refused', undefined, apiCode));

    await expect(fillApplyFormAction(BEFORE, press({ vacancy_id: '7', profile_id: '3' }))).resolves.toEqual({
      answer: null,
      error,
      requestId: TEST_REQUEST_ID
    });
  });

  it('lets a failure that is not of the API through', async () => {
    vi.mocked(vacanciesAPI.fillApplyForm).mockRejectedValue(new TypeError('bug'));

    await expect(fillApplyFormAction(BEFORE, press({ vacancy_id: '7', profile_id: '3' }))).rejects.toThrow(TypeError);
  });
});
