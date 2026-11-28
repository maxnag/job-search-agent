import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SourceCandidateDecisionEnum, SourceCandidateStatusEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { addSource, decideSourceCandidate } from '@/server/a-p-i-client';
import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { SourceAddErrorEnum } from '@/sources/source-add-error.enum';

import { addSourceAction, decideCandidateAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/server/a-p-i-client', () => ({ addSource: vi.fn(), decideSourceCandidate: vi.fn() }));

const ANSWER = {
  created: true,
  scanQueued: true,
  source: { sourceId: 29, name: 'Example', url: 'https://careers.example.com/jobs', fetchMode: SourceFetchModeEnum.HTML },
  board: null,
  positions: null,
  passing: null,
  located: null
};

/**
 * The form as it is sent
 *
 * @param {Record<string, string>} fields
 *
 * @returns {FormData}
 */
function form(fields: Record<string, string>): FormData {
  const data = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }

  return data;
}

describe('addSourceAction', () => {
  const BEFORE = { answer: null, error: null };

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(addSource).mockReset();
  });

  it('adds a checked link and renders the section anew', async () => {
    vi.mocked(addSource).mockResolvedValue(ANSWER);

    await expect(addSourceAction(BEFORE, form({ url: ' https://careers.example.com/jobs ', name: 'Example' }))).resolves.toEqual({
      answer: ANSWER,
      error: null
    });
    expect(addSource).toHaveBeenCalledWith('https://careers.example.com/jobs', 'Example');
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/sources', 'page');
  });

  it('refuses a wrong link before the API is asked', async () => {
    await expect(addSourceAction(BEFORE, form({ url: 'ftp://careers.example.com' }))).resolves.toEqual({
      answer: null,
      error: SourceAddErrorEnum.URL_INVALID
    });
    expect(addSource).not.toHaveBeenCalled();
  });

  it.each([
    ['SOURCE_BOARD_UNREADABLE', SourceAddErrorEnum.BOARD_UNREADABLE],
    ['SOURCE_URL_INVALID', SourceAddErrorEnum.URL_INVALID],
    [undefined, SourceAddErrorEnum.FAILED]
  ])('tells why the API refused the link — %s', async (apiCode, error) => {
    vi.mocked(addSource).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_ERROR, 'refused', undefined, apiCode));

    await expect(addSourceAction(BEFORE, form({ url: 'https://jobs.lever.co/nobody' }))).resolves.toEqual({ answer: null, error });
  });

  it('passes on a failure that is not of the API', async () => {
    vi.mocked(addSource).mockRejectedValue(new Error('bug'));

    await expect(addSourceAction(BEFORE, form({ url: 'https://careers.example.com' }))).rejects.toThrow('bug');
  });
});

describe('decideCandidateAction', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(decideSourceCandidate).mockReset();
  });

  it('applies the decision and renders the section anew', async () => {
    vi.mocked(decideSourceCandidate).mockResolvedValue({ status: SourceCandidateStatusEnum.ADDED, sourceId: 31 });

    await expect(decideCandidateAction(7, SourceCandidateDecisionEnum.ADD)).resolves.toBe(true);
    expect(decideSourceCandidate).toHaveBeenCalledWith(7, SourceCandidateDecisionEnum.ADD);
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/sources', 'page');
  });

  it('refuses a wrong id or decision before the API is asked', async () => {
    await expect(decideCandidateAction(0, SourceCandidateDecisionEnum.ADD)).resolves.toBe(false);
    await expect(decideCandidateAction(7, 'keep' as SourceCandidateDecisionEnum)).resolves.toBe(false);
    expect(decideSourceCandidate).not.toHaveBeenCalled();
  });

  it('says a failure of the API, and passes on any other', async () => {
    vi.mocked(decideSourceCandidate).mockRejectedValueOnce(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));
    vi.mocked(decideSourceCandidate).mockRejectedValueOnce(new Error('bug'));

    await expect(decideCandidateAction(7, SourceCandidateDecisionEnum.IGNORE)).resolves.toBe(false);
    await expect(decideCandidateAction(7, SourceCandidateDecisionEnum.IGNORE)).rejects.toThrow('bug');
  });
});
