import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';

import { recordAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { recordAction: vi.fn() } }));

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

    await expect(recordAction(BEFORE, press({ vacancyId: '7', kind: 'applied' }))).resolves.toEqual({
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

    await recordAction(BEFORE, press({ vacancyId: '7', kind: 'applied', channel: 'email', profileId: '2' }));
    await recordAction(BEFORE, press({ vacancyId: '7', kind: 'applied', channel: '', profileId: '' }));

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

  it('keeps the choice as it was and says so when the API fails', async () => {
    vi.mocked(vacanciesAPI.recordAction).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

    await expect(recordAction(BEFORE, press({ vacancyId: '7', kind: 'applied' }))).resolves.toEqual({ ...BEFORE, failed: true });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown choice', { vacancyId: '7', kind: 'maybe' }],
    ['a vacancy that is no number', { vacancyId: 'seven', kind: 'applied' }],
    ['an unknown channel', { vacancyId: '7', kind: 'applied', channel: 'ats' }],
    ['a profile that is no number', { vacancyId: '7', kind: 'applied', profileId: 'lead' }]
  ])('sends nothing for %s', async (_case, fields) => {
    await expect(recordAction(BEFORE, press(fields))).resolves.toEqual({ ...BEFORE, failed: true });
    expect(vacanciesAPI.recordAction).not.toHaveBeenCalled();
  });

  it('does not swallow an error that is not about the API', async () => {
    vi.mocked(vacanciesAPI.recordAction).mockRejectedValue(new RangeError('bug'));

    await expect(recordAction(BEFORE, press({ vacancyId: '7', kind: 'applied' }))).rejects.toThrow(RangeError);
  });
});
