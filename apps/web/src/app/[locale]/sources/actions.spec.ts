import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SourceCandidateDecisionEnum, SourceCandidateStatusEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { sourcesAPI } from '@/server/api/sources.a-p-i';
import { SourceAddErrorEnum } from '@/sources/source-add-error.enum';

import { TEST_REQUEST_ID } from '../../../../test/server-logger.mock';
import { addSourceAction, decideCandidateAction, setSourceActiveAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/server/api/sources.a-p-i', () => ({ sourcesAPI: { add: vi.fn(), decideCandidate: vi.fn(), setActive: vi.fn() } }));

const ANSWER = {
  created: true,
  scanQueued: true,
  source: { sourceId: 29, name: 'Example', url: 'https://careers.example.com/jobs', fetchMode: SourceFetchModeEnum.HTML },
  board: null,
  positions: null,
  entries: null,
  passing: null,
  located: null,
  similar: [],
  looksLikePosting: false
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
    vi.mocked(sourcesAPI.add).mockReset();
  });

  it('adds a checked link and renders the section anew', async () => {
    vi.mocked(sourcesAPI.add).mockResolvedValue(ANSWER);

    await expect(addSourceAction(BEFORE, form({ url: ' https://careers.example.com/jobs ', name: 'Example' }))).resolves.toEqual({
      answer: ANSWER,
      error: null
    });
    expect(sourcesAPI.add).toHaveBeenCalledWith('https://careers.example.com/jobs', 'Example');
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/sources', 'page');
  });

  it('refuses a wrong link before the API is asked', async () => {
    await expect(addSourceAction(BEFORE, form({ url: 'ftp://careers.example.com' }))).resolves.toEqual({
      answer: null,
      error: SourceAddErrorEnum.URL_INVALID
    });
    expect(sourcesAPI.add).not.toHaveBeenCalled();
  });

  it.each([
    ['SOURCE_BOARD_UNREADABLE', SourceAddErrorEnum.BOARD_UNREADABLE],
    ['SOURCE_PAGE_UNREADABLE', SourceAddErrorEnum.PAGE_UNREADABLE],
    ['SOURCE_URL_INVALID', SourceAddErrorEnum.URL_INVALID],
    [undefined, SourceAddErrorEnum.FAILED]
  ])('tells why the API refused the link — %s', async (apiCode, error) => {
    vi.mocked(sourcesAPI.add).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_ERROR, 'refused', undefined, apiCode));

    await expect(addSourceAction(BEFORE, form({ url: 'https://jobs.lever.co/nobody' }))).resolves.toEqual({
      answer: null,
      error,
      requestId: TEST_REQUEST_ID
    });
  });

  it('passes on a failure that is not of the API', async () => {
    vi.mocked(sourcesAPI.add).mockRejectedValue(new Error('bug'));

    await expect(addSourceAction(BEFORE, form({ url: 'https://careers.example.com' }))).rejects.toThrow('bug');
  });
});

describe('decideCandidateAction', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(sourcesAPI.decideCandidate).mockReset();
  });

  it('applies the decision and renders the section anew', async () => {
    vi.mocked(sourcesAPI.decideCandidate).mockResolvedValue({ status: SourceCandidateStatusEnum.ADDED, sourceId: 31 });

    await expect(decideCandidateAction(7, SourceCandidateDecisionEnum.ADD)).resolves.toBe(true);
    expect(sourcesAPI.decideCandidate).toHaveBeenCalledWith(7, SourceCandidateDecisionEnum.ADD);
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/sources', 'page');
  });

  it('refuses a wrong id or decision before the API is asked', async () => {
    await expect(decideCandidateAction(0, SourceCandidateDecisionEnum.ADD)).resolves.toBe(false);
    await expect(decideCandidateAction(7, 'keep' as SourceCandidateDecisionEnum)).resolves.toBe(false);
    expect(sourcesAPI.decideCandidate).not.toHaveBeenCalled();
  });

  it('says a failure of the API, and passes on any other', async () => {
    vi.mocked(sourcesAPI.decideCandidate).mockRejectedValueOnce(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));
    vi.mocked(sourcesAPI.decideCandidate).mockRejectedValueOnce(new Error('bug'));

    await expect(decideCandidateAction(7, SourceCandidateDecisionEnum.IGNORE)).resolves.toBe(false);
    await expect(decideCandidateAction(7, SourceCandidateDecisionEnum.IGNORE)).rejects.toThrow('bug');
  });
});

describe('setSourceActiveAction', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(sourcesAPI.setActive).mockReset();
  });

  it('switches the source and renders the section anew', async () => {
    vi.mocked(sourcesAPI.setActive).mockResolvedValue({ sourceId: 3, isActive: false });

    await expect(setSourceActiveAction(3, false)).resolves.toBe(true);
    expect(sourcesAPI.setActive).toHaveBeenCalledWith(3, false);
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/sources', 'page');
  });

  it('refuses a wrong id or state before the API is asked', async () => {
    await expect(setSourceActiveAction(0, true)).resolves.toBe(false);
    await expect(setSourceActiveAction(3, 'on' as unknown as boolean)).resolves.toBe(false);
    expect(sourcesAPI.setActive).not.toHaveBeenCalled();
  });

  it('says a failure of the API, and passes on any other', async () => {
    vi.mocked(sourcesAPI.setActive).mockRejectedValueOnce(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));
    vi.mocked(sourcesAPI.setActive).mockRejectedValueOnce(new Error('bug'));

    await expect(setSourceActiveAction(3, true)).resolves.toBe(false);
    await expect(setSourceActiveAction(3, true)).rejects.toThrow('bug');
  });
});
