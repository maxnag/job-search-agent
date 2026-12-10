import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SourceFetchModeEnum } from '@job-agent/shared';

import { type IRegisteredJobsDBTool, registerJobsDBTool } from '../../../../test/jobs-db-tool.harness.js';
import { SourceRegistrationErrorCodeEnum } from '../../search/enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from '../../search/errors/source-registration.error.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRegistrationService } from '../../search/services/source-registration.service.js';
import { JobsDBErrorCodeEnum } from '../enums/jobs-db-error-code.enum.js';
import { AddSourceTool } from './add-source.tool.js';

const URL = 'https://careers.example.com/jobs';

const SOURCE = {
  source_id: 29,
  source_name: 'Example',
  source_url: URL,
  source_fetch_mode: SourceFetchModeEnum.HTML,
  source_is_active: true
} as SourceRowType;

describe('AddSourceTool (unit)', () => {
  let moduleFixture: TestingModule;
  let registration: DeepMocked<SourceRegistrationService>;
  let tool: IRegisteredJobsDBTool;

  beforeEach(async () => {
    registration = createMock<SourceRegistrationService>();
    moduleFixture = await Test.createTestingModule({
      providers: [AddSourceTool, { provide: SourceRegistrationService, useValue: registration }]
    }).compile();

    tool = registerJobsDBTool(moduleFixture.get(AddSourceTool));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(moduleFixture.get(AddSourceTool)).toBeDefined();
  });

  it('registers as a write that reaches the web, called at once and only when asked', () => {
    expect(tool.name).toBe('add_source');
    expect(tool.annotations).toEqual({ readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true });
    expect(tool.description).toContain('Call it at once');
    expect(tool.description).toContain('Never call it unless the owner asks');
  });

  it('adds a page and says how to scan it now', async () => {
    registration.add.mockResolvedValue({ source: SOURCE, created: true, similar: [], looksLikePosting: false });

    const answer = await tool.call({ source_url: ` ${URL} `, name: ' Example ' });

    expect(registration.add).toHaveBeenCalledWith({ url: URL, name: 'Example' });
    expect(answer.data).toEqual({
      source_id: 29,
      name: 'Example',
      url: URL,
      fetch_mode: 'html',
      is_active: true,
      created: true,
      positions: null,
      entries: null,
      passing: null,
      similar: [],
      looks_like_posting: false
    });
    expect(answer.summary).toBe('Source #29 (Example) added; the schedule scans it, or now: pnpm sources:scan --source 29');
  });

  it('warns of a similar source and of an address of one vacancy', async () => {
    registration.add.mockResolvedValue({
      source: SOURCE,
      created: true,
      similar: [{ ...SOURCE, source_id: 3, source_url: 'https://jobs.lever.co/example' }],
      looksLikePosting: true
    });

    const answer = await tool.call({ source_url: URL });

    expect(answer.data).toMatchObject({
      similar: [{ source_id: 3, name: 'Example', url: 'https://jobs.lever.co/example' }],
      looks_like_posting: true
    });
    expect(answer.summary).toContain('looks like the same company as #3; the address looks like one vacancy, not a list');
  });

  it('answers what a board gave', async () => {
    registration.add.mockResolvedValue({ source: SOURCE, created: true, positions: 20, passing: 4 });

    expect((await tool.call({ source_url: URL })).data).toMatchObject({
      positions: 20,
      passing: 4,
      similar: [],
      looks_like_posting: false
    });
  });

  it('answers the entries of a feed and says the scan opens their pages', async () => {
    registration.add.mockResolvedValue({ source: { ...SOURCE, source_fetch_mode: SourceFetchModeEnum.FEED }, created: true, entries: 69 });

    const answer = await tool.call({ source_url: URL });

    expect(answer.data).toMatchObject({ fetch_mode: 'feed', entries: 69, positions: null });
    expect(answer.summary).toContain('a feed of 69 entries — the scan opens the page of each new one');
  });

  it('names the source that already has the link and says it is switched off', async () => {
    registration.add.mockResolvedValue({ source: { ...SOURCE, source_is_active: false }, created: false });

    const answer = await tool.call({ source_url: URL });

    expect(answer.data).toMatchObject({ created: false, is_active: false });
    expect(answer.summary).toBe('Source #29 (Example) is already a source; it is switched off');
  });

  it.each([
    [SourceRegistrationErrorCodeEnum.SOURCE_URL_INVALID, JobsDBErrorCodeEnum.SOURCE_URL_INVALID, 'the link or its board was not read', 0],
    [
      SourceRegistrationErrorCodeEnum.SOURCE_BOARD_UNREADABLE,
      JobsDBErrorCodeEnum.SOURCE_BOARD_UNREADABLE,
      'the link or its board was not read',
      1
    ],
    [SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE, JobsDBErrorCodeEnum.SOURCE_PAGE_UNREADABLE, 'the site did not answer', 1]
  ])('refuses with a code for %s', async (code, refused, detail, warnings) => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    registration.add.mockRejectedValue(new SourceRegistrationError(code, 'the site did not answer'));

    await expect(tool.call({ source_url: URL })).rejects.toMatchObject({ code: refused, detail: `${detail}; nothing was added` });
    expect(warnSpy).toHaveBeenCalledTimes(warnings);
  });

  it('passes any other failure on', async () => {
    registration.add.mockRejectedValue(new Error('database down'));

    await expect(tool.call({ source_url: URL })).rejects.toThrow('database down');
  });

  it('takes only an http(s) link and a name that is not too long', () => {
    expect(tool.accepts({})).toBe(false);
    expect(tool.accepts({ source_url: 'careers' })).toBe(false);
    expect(tool.accepts({ source_url: 'ftp://careers.example.com' })).toBe(false);
    expect(tool.accepts({ source_url: URL, name: 'x'.repeat(201) })).toBe(false);
    expect(tool.accepts({ source_url: URL })).toBe(true);
  });
});
