import { readFile } from 'node:fs/promises';

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { LLMStepEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { LLMClient } from '../../llm/clients/l-l-m.client.js';
import { fenceUntrusted } from '../../llm/helpers/untrusted-text.helper.js';
import { VACANCY_FIELD_LIMITS, clipNullable, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import { askedLinks, listingLink, splitByMemory, storedPosition } from '../helpers/listing-memory.helper.js';
import { renderLinkCandidates } from '../helpers/listing-page.helper.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingClassification } from '../interfaces/listing-classification.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingLinks } from '../interfaces/listing-links.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import { vacancyListingSchema } from '../schemas/vacancy-listing.schema.js';

/**
 * Prompt of the listing step, copied next to the compiled code by the build
 *
 * @type {URL}
 */
const PROMPT_URL = new URL('../prompts/vacancy-listing.md', import.meta.url);

/**
 * Tag the links are fenced in — the prompt names it
 *
 * @type {string}
 */
const LINKS_TAG = 'links';

/**
 * Turns a listing into its positions: its pages are reduced to numbered links by code, the LLM picks and classifies the
 * vacancies among them, code maps the numbers back to the URLs. The positions of an applicant tracking system come as
 * such links too — the LLM only classifies them
 */
@Injectable()
export class ListingExtractionService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ListingExtractionService.name);

  /**
   * @param {LLMClient} llmClient
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly llmClient: LLMClient,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Positions of a listing read page after page, with the gaps that kept part of it out of sight. A link of a vacancy
   * of the source the LLM has read is taken from the database, a duplicate of another vacancy whose link has not
   * changed from its stored reading, a link it did not take for a posting and that has not changed is left out; only
   * the rest goes to the LLM — none left, no call. An answer that names no posting at all for a source with open
   * vacancies may be a failure, so its new links are not stored as not postings and go to the LLM again on the next
   * scan
   *
   * @param {IListingLinks} listing
   * @param {string} sourceName Company of the positions the listing does not name a company for
   * @param {IListingMemory} memory
   * @param {boolean} hasOpenVacancies Whether the source has open vacancies
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if the answer does not match the schema
   *
   * @returns {Promise<IListingExtraction>}
   */
  async extract(
    listing: IListingLinks,
    sourceName: string,
    memory: IListingMemory,
    hasOpenVacancies: boolean
  ): Promise<IListingExtraction> {
    const { pages, candidates, gaps } = listing;
    const reused = candidates.flatMap(candidate => {
      const vacancy = memory.vacancies.get(candidate.url);

      return vacancy ? [storedPosition(vacancy)] : [];
    });
    const { ignored, remembered, rest } = splitByMemory(
      candidates.filter(candidate => !memory.vacancies.has(candidate.url)),
      memory
    );
    const asked = rest.map(listingLink);
    const classification = await this.classify(listing.url, rest, sourceName);
    const notPostings = classification.notPostings.map(listingLink);
    const answered = rest.length === 0 || classification.positions.length > 0 || !hasOpenVacancies;
    const readURLs = new Set(classification.positions.map(position => position.url));
    const { askedNew, askedChanged } = askedLinks(asked, memory.storedHashes);

    this.logger.debug({
      message: 'Listing read',
      links: candidates.length,
      reused: reused.length,
      remembered: remembered.length,
      ignored: ignored.length,
      asked_new: askedNew,
      asked_changed: askedChanged,
      answered
    });

    return {
      pages,
      links: candidates.length,
      positions: [...reused, ...remembered, ...classification.positions],
      reused: reused.length + remembered.length,
      ignoredURLs: ignored.map(link => link.url),
      notPostings: answered ? notPostings : notPostings.filter(link => memory.staleNotPostings.get(link.url) === link.hash),
      readLinks: asked.filter(link => readURLs.has(link.url)),
      rememberedURLs: remembered.map(position => position.url),
      gaps
    };
  }

  /**
   * The links that are vacancies, classified by the LLM, and the ones that are not — at most `LISTING_BATCH_SIZE`
   * links per call, so the answer fits the output limit even when every link is a posting; no link, no call
   *
   * @param {string} pageURL Address of the listing the links come from
   * @param {readonly ILinkCandidate[]} candidates
   * @param {string | undefined} sourceName Company of the positions the listing does not name a company for; without
   *   it such a position is left out
   * @param {boolean} [withURLs] False when every link is a posting and its URL tells the LLM nothing
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if an answer does not match the schema
   *
   * @returns {Promise<IListingClassification>}
   */
  async classify(
    pageURL: string,
    candidates: readonly ILinkCandidate[],
    sourceName: string | undefined,
    withURLs = true
  ): Promise<IListingClassification> {
    const chunkSize = this.configService.get('LISTING_BATCH_SIZE', { infer: true });
    const byURL = new Map<string, IListedPosition>();

    for (let start = 0; start < candidates.length; start += chunkSize) {
      const positions = await this.classifyChunk(pageURL, candidates.slice(start, start + chunkSize), sourceName, withURLs);

      for (const position of positions) {
        if (!byURL.has(position.url)) {
          byURL.set(position.url, position);
        }
      }
    }

    return { positions: [...byURL.values()], notPostings: candidates.filter(candidate => !byURL.has(candidate.url)) };
  }

  /**
   * One LLM call over a part of the links
   *
   * @param {string} pageURL
   * @param {readonly ILinkCandidate[]} candidates
   * @param {string | undefined} sourceName
   * @param {boolean} withURLs
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if the answer does not match the schema
   *
   * @returns {Promise<IListedPosition[]>}
   */
  private async classifyChunk(
    pageURL: string,
    candidates: readonly ILinkCandidate[],
    sourceName: string | undefined,
    withURLs: boolean
  ): Promise<IListedPosition[]> {
    const { data, model } = await this.llmClient.generateBySchema({
      step: LLMStepEnum.LISTING,
      system: await readFile(PROMPT_URL, 'utf8'),
      prompt: fenceUntrusted(LINKS_TAG, renderLinkCandidates(pageURL, candidates, withURLs)),
      schema: vacancyListingSchema
    });
    const byURL = new Map<string, IListedPosition>();
    const listingReadAt = new Date();
    let unknownLinks = 0;
    let withoutCompany = 0;

    for (const position of data.positions) {
      const candidate = candidates[position.link];

      if (!candidate) {
        unknownLinks++;

        continue;
      }

      if (byURL.has(candidate.url)) {
        continue;
      }

      const company = position.company?.trim() || sourceName;

      if (!company) {
        withoutCompany++;

        continue;
      }

      byURL.set(candidate.url, {
        url: candidate.url,
        title: clipText(position.title, VACANCY_FIELD_LIMITS.title),
        company: clipText(company, VACANCY_FIELD_LIMITS.company),
        country: position.country?.toUpperCase() ?? null,
        city: clipNullable(position.city, VACANCY_FIELD_LIMITS.city),
        workMode: position.work_mode,
        roleFamily: position.role_family,
        level: position.level,
        listingReadAt
      });
    }

    if (unknownLinks > 0) {
      this.logger.warn({ message: 'Listing answer named links the page does not have', model, unknown_links: unknownLinks });
    }

    this.logger.debug({
      message: 'Listing classified',
      model,
      links: candidates.length,
      positions: byURL.size,
      without_company: withoutCompany
    });

    return [...byURL.values()];
  }
}
