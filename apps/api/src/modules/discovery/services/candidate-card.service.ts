import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { SourceCandidateRepository } from '../repositories/source-candidate.repository.js';

/**
 * Queues the Telegram cards of the proposed boards
 */
@Injectable()
export class CandidateCardService {
  /**
   * @param {SourceCandidateRepository} sourceCandidateRepository
   * @param {PipelineEventsService} pipelineEventsService
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly sourceCandidateRepository: SourceCandidateRepository,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Queue the cards of the proposed boards never offered yet, the most matching first, up to `DISCOVER_MAX_CARDS`
   * cards waiting for a decision — the cards still open count, however many runs queued them. A board left out gets its
   * card from a later run, once there is room
   *
   * @returns {Promise<number>} The number of cards queued
   */
  async queueCards(): Promise<number> {
    const room = this.configService.get('DISCOVER_MAX_CARDS', { infer: true }) - (await this.sourceCandidateRepository.countOpenCards());

    if (room <= 0) {
      return 0;
    }

    const candidates = await this.sourceCandidateRepository.findUnnotified(room);

    for (const candidate of candidates) {
      await this.pipelineEventsService.sourceCandidateProposed(candidate.source_candidate_id);
    }

    await this.sourceCandidateRepository.markNotified(candidates.map(candidate => candidate.source_candidate_id));

    return candidates.length;
  }
}
