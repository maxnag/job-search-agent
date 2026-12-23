import { BadGatewayException, BadRequestException, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import { normalizeVacancyExtraction } from '../../extraction/helpers/vacancy-normalization.helper.js';
import { compactText } from '../../extraction/helpers/vacancy-text.helper.js';
import type { VacancyExtractionType } from '../../extraction/schemas/vacancy-extraction.schema.js';
import { VacancyExtractionOrchestrator } from '../../extraction/services/vacancy-extraction.orchestrator.js';
import { VacancyExtractionService } from '../../extraction/services/vacancy-extraction.service.js';
import { openedVacancyURL } from '../../job-mail/helpers/opened-vacancy-url.helper.js';
import { ManualVacancyService } from '../../job-mail/services/manual-vacancy.service.js';
import type { ISchemaResult } from '../../llm/interfaces/l-l-m-client.interface.js';
import { VacancyMatchingService } from '../../matching/services/vacancy-matching.service.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { VacanciesAPIErrorCodeEnum } from '../enums/vacancies-a-p-i-error-code.enum.js';
import type { VacancyFromTextBodyType } from '../schemas/vacancy-from-text-body.schema.js';

/**
 * Reads a vacancy from the text the owner copied from its page: the LLM extracts the facts, the vacancy is found or
 * added, the code matches it with the resumes. The page itself is never requested, and no card is sent — the owner is
 * looking at the vacancy. Nothing is written before the text proves to be a vacancy
 */
@Injectable()
export class PastedVacancyService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(PastedVacancyService.name);

  /**
   * @param {VacancyExtractionService} vacancyExtractionService
   * @param {VacancyExtractionOrchestrator} vacancyExtractionOrchestrator
   * @param {VacancyMatchingService} vacancyMatchingService
   * @param {ManualVacancyService} manualVacancyService
   * @param {VacancyRepository} vacancyRepository
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly vacancyExtractionService: VacancyExtractionService,
    private readonly vacancyExtractionOrchestrator: VacancyExtractionOrchestrator,
    private readonly vacancyMatchingService: VacancyMatchingService,
    private readonly manualVacancyService: ManualVacancyService,
    private readonly vacancyRepository: VacancyRepository,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Store the vacancy of a pasted text with its verdicts
   *
   * @param {VacancyFromTextBodyType} body
   *
   * @throws {BadRequestException} `VACANCY_TEXT_TOO_SHORT`
   * @throws {UnprocessableEntityException} `VACANCY_URL_UNKNOWN` or `VACANCY_NOT_POSTING`
   * @throws {BadGatewayException} `VACANCY_EXTRACTION_FAILED` if the LLM did not read the text
   * @throws {Error} `VACANCY_NOT_FOUND` if the vacancy is gone before it is written
   *
   * @returns {Promise<number>} Vacancy id
   */
  async add(body: VacancyFromTextBodyType): Promise<number> {
    const text = compactText(body.text, this.configService.get('VACANCY_TEXT_MAX_CHARS', { infer: true }));

    if (text.length < this.configService.get('VACANCY_MIN_TEXT_CHARS', { infer: true })) {
      throw new BadRequestException({ code: VacanciesAPIErrorCodeEnum.VACANCY_TEXT_TOO_SHORT, message: 'The text is too short' });
    }

    const url = openedVacancyURL(body.url);

    if (!url) {
      throw new UnprocessableEntityException({
        code: VacanciesAPIErrorCodeEnum.VACANCY_URL_UNKNOWN,
        message: 'The address names no vacancy'
      });
    }

    const { data, model } = await this.extract(text, body.pageTitle);

    if (!data.is_open) {
      throw new UnprocessableEntityException({
        code: VacanciesAPIErrorCodeEnum.VACANCY_NOT_POSTING,
        message: 'The text is not an open vacancy'
      });
    }

    const extracted = normalizeVacancyExtraction(data, model);
    const { vacancyId, created } = await this.manualVacancyService.findOrCreate({
      url,
      title: extracted.title,
      company: extracted.company ?? new URL(url).hostname,
      country: extracted.country ?? undefined
    });
    const vacancy = await this.vacancyRepository.findOne(vacancyId);

    if (!vacancy) {
      throw new Error(`VACANCY_NOT_FOUND: ${vacancyId}`);
    }

    /** Without the hash the crawler reads the page anew: a wrong reading of a pasted text never stays for good */
    const matched = await this.vacancyExtractionOrchestrator.storeExtraction(vacancy, extracted, {
      vacancy_text_hash: null,
      vacancy_closed_at: null
    });

    await this.vacancyMatchingService.markShown(matched.notifiableMatchIds);
    this.logger.log({
      message: 'Vacancy read from a pasted text',
      vacancy_id: vacancyId,
      created,
      model,
      ...matched.verdicts,
      characters: text.length
    });

    return vacancyId;
  }

  /**
   * Extract the facts of the text, a failure of the LLM turned into an answer with a code
   *
   * @param {string} text
   * @param {string} pageTitle
   *
   * @throws {BadGatewayException} `VACANCY_EXTRACTION_FAILED`
   *
   * @returns {Promise<ISchemaResult<VacancyExtractionType>>}
   */
  private async extract(text: string, pageTitle: string): Promise<ISchemaResult<VacancyExtractionType>> {
    try {
      return await this.vacancyExtractionService.extractPasted(text, pageTitle);
    } catch (error) {
      this.logger.warn({ message: 'Pasted text not read by the LLM', characters: text.length, err: error });

      throw new BadGatewayException(
        { code: VacanciesAPIErrorCodeEnum.VACANCY_EXTRACTION_FAILED, message: 'The text was not read' },
        { cause: error }
      );
    }
  }
}
