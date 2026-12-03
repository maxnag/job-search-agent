import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type IRegisteredJobsDBTool, registerJobsDBTool } from '../../../../test/jobs-db-tool.harness.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { JobsDBErrorCodeEnum } from '../enums/jobs-db-error-code.enum.js';
import { SetSourceActiveTool } from './set-source-active.tool.js';

const SOURCE = {
  source_id: 29,
  source_name: 'Example',
  source_url: 'https://careers.example.com/jobs',
  source_is_active: true
} as SourceRowType;

describe('SetSourceActiveTool (unit)', () => {
  let moduleFixture: TestingModule;
  let sources: DeepMocked<SourceRepository>;
  let tool: IRegisteredJobsDBTool;

  beforeEach(async () => {
    sources = createMock<SourceRepository>();
    sources.findOne.mockResolvedValue(SOURCE);
    moduleFixture = await Test.createTestingModule({
      providers: [SetSourceActiveTool, { provide: SourceRepository, useValue: sources }]
    }).compile();

    tool = registerJobsDBTool(moduleFixture.get(SetSourceActiveTool));
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(moduleFixture.get(SetSourceActiveTool)).toBeDefined();
  });

  it('registers as a write, called only when the owner asks', () => {
    expect(tool.name).toBe('set_source_active');
    expect(tool.annotations).toEqual({ readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false });
    expect(tool.description).toContain('only when the owner asks');
  });

  it('switches a source off', async () => {
    sources.setActive.mockResolvedValue({ ...SOURCE, source_is_active: false });

    const answer = await tool.call({ source_id: 29, is_active: false });

    expect(sources.setActive).toHaveBeenCalledWith(29, false);
    expect(answer.data).toEqual({ source_id: 29, name: 'Example', url: SOURCE.source_url, is_active: false, changed: true });
    expect(answer.summary).toBe('Source #29 (Example) switched off');
  });

  it('stores nothing when the source already is so', async () => {
    const answer = await tool.call({ source_id: 29, is_active: true });

    expect(sources.setActive).not.toHaveBeenCalled();
    expect(answer.data).toMatchObject({ is_active: true, changed: false });
    expect(answer.summary).toBe('Source #29 (Example) was already on');
  });

  it('refuses a source that does not exist', async () => {
    sources.findOne.mockResolvedValue(undefined);

    await expect(tool.call({ source_id: 999, is_active: false })).rejects.toMatchObject({ code: JobsDBErrorCodeEnum.SOURCE_NOT_FOUND });
    expect(sources.setActive).not.toHaveBeenCalled();
  });

  it('needs the source and the state', () => {
    expect(tool.accepts({ source_id: 29 })).toBe(false);
    expect(tool.accepts({ is_active: true })).toBe(false);
    expect(tool.accepts({ source_id: 0, is_active: true })).toBe(false);
    expect(tool.accepts({ source_id: 29, is_active: true })).toBe(true);
  });
});
