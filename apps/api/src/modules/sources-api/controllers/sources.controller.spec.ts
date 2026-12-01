import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { HttpStatus, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type ISourceAddAnswer, SourceCandidateDecisionEnum, SourceCandidateStatusEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { sourceListQuerySchema } from '../schemas/source-list-query.schema.js';
import { SourcesAPIService } from '../services/sources-a-p-i.service.js';
import { SourcesController } from './sources.controller.js';

const ANSWER: ISourceAddAnswer = {
  created: true,
  scan_queued: true,
  source: { source_id: 29, name: 'Example', url: 'https://careers.example.com/jobs', fetch_mode: SourceFetchModeEnum.HTML },
  board: null,
  positions: null,
  passing: null,
  located: null
};

describe('SourcesController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SourcesController;
  let service: DeepMocked<SourcesAPIService>;
  let response: DeepMocked<Response>;

  beforeEach(async () => {
    service = createMock<SourcesAPIService>();
    response = createMock<Response>();
    moduleFixture = await Test.createTestingModule({
      controllers: [SourcesController],
      providers: [{ provide: SourcesAPIService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(SourcesController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('passes the countries of the query on as the countries of the counts', async () => {
    service.findAll.mockResolvedValue([]);

    await subjectUnderTest.findAll(sourceListQuerySchema.parse({ active: 'true', country: ['IL', 'UA'] }));

    expect(service.findAll).toHaveBeenCalledWith({ active: true, countries: ['IL', 'UA'] });
  });

  it('answers the candidates of a status', async () => {
    service.findCandidates.mockResolvedValue([]);

    await expect(subjectUnderTest.findCandidates({ status: SourceCandidateStatusEnum.PROPOSED })).resolves.toEqual([]);
    expect(service.findCandidates).toHaveBeenCalledWith(SourceCandidateStatusEnum.PROPOSED);
  });

  it.each([
    ['201 for a new source', true, HttpStatus.CREATED],
    ['200 for a link that already is a source', false, HttpStatus.OK]
  ])('answers %s', async (_case, created, status) => {
    service.create.mockResolvedValue({ ...ANSWER, created, scan_queued: created });

    await subjectUnderTest.create({ url: ANSWER.source.url }, response);

    expect(response.status).toHaveBeenCalledWith(status);
  });

  it('applies a decision about a candidate', async () => {
    service.decide.mockResolvedValue({ status: SourceCandidateStatusEnum.IGNORED, source_id: null });

    await expect(subjectUnderTest.decide(7, { decision: SourceCandidateDecisionEnum.IGNORE })).resolves.toEqual({
      status: SourceCandidateStatusEnum.IGNORED,
      source_id: null
    });
  });

  it('passes on a candidate that does not exist', async () => {
    service.decide.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.decide(99, { decision: SourceCandidateDecisionEnum.ADD })).rejects.toThrow(NotFoundException);
  });
});
