import { Injectable, Logger } from '@nestjs/common';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { UNKNOWN_COUNTRY, sameVacancy } from '../../vacancies/helpers/same-vacancy.helper.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import { vacancyDedupKey } from '../../vacancies/helpers/vacancy-key.helper.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import type { IManualVacancy, IManualVacancyRequest } from '../interfaces/manual-vacancy.interface.js';

/**
 * URL of the one source that holds the vacancies added by their link — it has no page
 *
 * @type {string}
 */
const MANUAL_SOURCE_URL = 'manual:';

/**
 * Name of that source
 *
 * @type {string}
 */
const MANUAL_SOURCE_NAME = 'Added by hand';

/**
 * Finds the vacancy of a link the owner gives, or adds it under the source of the vacancies added by hand — created
 * on its first vacancy, never scanned. A known vacancy is the one with the URL, or with the same company and title
 * in the country, as a scan tells it; a new one waits at `listed` with the title and the company given until its page is read
 */
@Injectable()
export class ManualVacancyService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ManualVacancyService.name);

  /**
   * @param {SourceRepository} sourceRepository
   * @param {VacancyRepository} vacancyRepository
   */
  constructor(
    private readonly sourceRepository: SourceRepository,
    private readonly vacancyRepository: VacancyRepository
  ) {}

  /**
   * The vacancy of the link: found, or added
   *
   * @param {IManualVacancyRequest} request
   *
   * @throws {Error} `MANUAL_VACANCY_NOT_CREATED` if the vacancy is neither found nor added
   *
   * @returns {Promise<IManualVacancy>}
   */
  async findOrCreate(request: IManualVacancyRequest): Promise<IManualVacancy> {
    const title = clipText(request.title, VACANCY_FIELD_LIMITS.title);
    const company = clipText(request.company, VACANCY_FIELD_LIMITS.company);
    const country = request.country ?? UNKNOWN_COUNTRY;
    const dedupKey = vacancyDedupKey(company, title);
    const known = await this.findKnown(request.url, dedupKey, country);

    if (known) {
      return { vacancyId: known.vacancy_id, created: false };
    }

    const source = await this.manualSource();
    const created = await this.vacancyRepository.create({
      source_id: source.source_id,
      vacancy_url: request.url,
      vacancy_title: title,
      vacancy_company: company,
      vacancy_dedup_key: dedupKey,
      vacancy_dedup_country: country
    });

    if (created) {
      this.logger.log({ message: 'Vacancy added by its link', vacancy_id: created.vacancy_id, source_id: source.source_id });

      return { vacancyId: created.vacancy_id, created: true };
    }

    const existing = await this.findKnown(request.url, dedupKey, country);

    if (!existing) {
      throw new Error('MANUAL_VACANCY_NOT_CREATED: the vacancy of the link is neither found nor added');
    }

    return { vacancyId: existing.vacancy_id, created: false };
  }

  /**
   * The known vacancy with the URL, else the one with the company and the title in the country
   *
   * @param {string} url
   * @param {string} dedupKey
   * @param {string} country Empty when unknown
   *
   * @returns {Promise<VacancyRowType | undefined>}
   */
  private async findKnown(url: string, dedupKey: string, country: string): Promise<VacancyRowType | undefined> {
    const rows = await this.vacancyRepository.findKnown([url], [dedupKey]);
    const sameKey = rows.filter(row => row.vacancy_dedup_key === dedupKey).sort((left, right) => left.vacancy_id - right.vacancy_id);

    return rows.find(row => row.vacancy_url === url) ?? sameVacancy(sameKey, country);
  }

  /**
   * The source of the vacancies added by hand — found, or created on its first vacancy
   *
   * @throws {Error} `MANUAL_SOURCE_NOT_CREATED` if the source is neither found nor created
   *
   * @returns {Promise<SourceRowType>}
   */
  private async manualSource(): Promise<SourceRowType> {
    const known = await this.sourceRepository.findByURL(MANUAL_SOURCE_URL);

    if (known) {
      return known;
    }

    const created =
      (await this.sourceRepository.create({
        source_name: MANUAL_SOURCE_NAME,
        source_url: MANUAL_SOURCE_URL,
        source_fetch_mode: SourceFetchModeEnum.MANUAL
      })) ?? (await this.sourceRepository.findByURL(MANUAL_SOURCE_URL));

    if (!created) {
      throw new Error(`MANUAL_SOURCE_NOT_CREATED: ${MANUAL_SOURCE_URL}`);
    }

    this.logger.log({ message: 'Manual source created', source_id: created.source_id });

    return created;
  }
}
