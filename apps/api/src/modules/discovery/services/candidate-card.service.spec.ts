import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';
import { SourceCandidateRepository } from '../repositories/source-candidate.repository.js';
import { CandidateCardService } from './candidate-card.service.js';

describe('CandidateCardService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: CandidateCardService;
  let candidates: DeepMocked<SourceCandidateRepository>;
  let events: DeepMocked<PipelineEventsService>;

  beforeEach(async () => {
    candidates = createMock<SourceCandidateRepository>();
    events = createMock<PipelineEventsService>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        CandidateCardService,
        { provide: SourceCandidateRepository, useValue: candidates },
        { provide: PipelineEventsService, useValue: events },
        { provide: ConfigService, useValue: createConfigMock({ DISCOVER_MAX_CARDS: 10 }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(CandidateCardService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('queues the boards never offered, whichever run proposed them, up to the room left, and marks them', async () => {
    candidates.countOpenCards.mockResolvedValue(7);
    candidates.findUnnotified.mockResolvedValue([{ source_candidate_id: 3 }, { source_candidate_id: 4 }] as SourceCandidateRowType[]);

    await expect(subjectUnderTest.queueCards()).resolves.toBe(2);
    expect(candidates.findUnnotified).toHaveBeenCalledWith(3);
    expect(events.sourceCandidateProposed.mock.calls).toEqual([[3], [4]]);
    expect(candidates.markNotified).toHaveBeenCalledWith([3, 4]);
  });

  it.each([10, 12])('queues no card when %i cards are open', async open => {
    candidates.countOpenCards.mockResolvedValue(open);

    await expect(subjectUnderTest.queueCards()).resolves.toBe(0);
    expect(candidates.findUnnotified).not.toHaveBeenCalled();
    expect(candidates.markNotified).not.toHaveBeenCalled();
  });
});
