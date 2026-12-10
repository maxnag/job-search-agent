import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import type { McpServer } from '@job-agent/mcp';
import { SourceFetchModeEnum } from '@job-agent/shared';

import { SourceRegistrationErrorCodeEnum } from '../../search/enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from '../../search/errors/source-registration.error.js';
import type { ISourceRegistrationResult } from '../../search/interfaces/source-registration.interface.js';
import { sourceNameSchema } from '../../search/schemas/source-name.schema.js';
import { sourceURLSchema } from '../../search/schemas/source-url.schema.js';
import { SourceRegistrationService } from '../../search/services/source-registration.service.js';
import { JobsDBErrorCodeEnum } from '../enums/jobs-db-error-code.enum.js';
import { JobsDBToolError } from '../errors/jobs-db-tool.error.js';
import { UNTRUSTED_TEXT_NOTE } from '../helpers/jobs-db-tool.constants.js';
import type { IJobsDBTool, IToolAnswer } from '../interfaces/jobs-db-tool.interface.js';
import type { IToolRunner } from '../interfaces/tool-runner.interface.js';

/**
 * Name of the tool
 *
 * @type {string}
 */
const NAME = 'add_source';

/**
 * Input of the tool
 *
 * @type {object}
 */
const INPUT = {
  source_url: sourceURLSchema.describe('The http(s) link exactly as the owner gave it'),
  name: sourceNameSchema.describe('Company name, only if the owner gave one')
};

/**
 * Output of the tool
 *
 * @type {object}
 */
const OUTPUT = {
  source_id: z.number().int().describe('Id of the new source, or of the one that already had the link'),
  name: z.string(),
  url: z.string().describe('The stored link; a link to an ATS board or to its position becomes the link of the board'),
  fetch_mode: z.enum(SourceFetchModeEnum),
  is_active: z.boolean().describe('false when the owner switched the source off — it is not scanned'),
  created: z.boolean().describe('false when the link already was a source — nothing new is stored'),
  positions: z.number().int().nullable().describe('Positions on a new board; null otherwise'),
  entries: z.number().int().nullable().describe('Entries of a new RSS or Atom feed; null otherwise'),
  passing: z.number().int().nullable().describe('Positions of a new board that pass the company and place screening; null otherwise'),
  similar: z
    .array(z.object({ source_id: z.number().int(), name: z.string(), url: z.string() }))
    .describe('Other sources that look like the same company; the new source is added anyway'),
  looks_like_posting: z.boolean().describe('The address looks like one vacancy, not a list — a guess; the source is added anyway')
};

/**
 * Code the model sees for a refusal of the registration
 *
 * @type {Readonly<Record<SourceRegistrationErrorCodeEnum, JobsDBErrorCodeEnum>>}
 */
const REFUSALS: Readonly<Record<SourceRegistrationErrorCodeEnum, JobsDBErrorCodeEnum>> = {
  [SourceRegistrationErrorCodeEnum.SOURCE_URL_INVALID]: JobsDBErrorCodeEnum.SOURCE_URL_INVALID,
  [SourceRegistrationErrorCodeEnum.SOURCE_BOARD_UNREADABLE]: JobsDBErrorCodeEnum.SOURCE_BOARD_UNREADABLE,
  [SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE]: JobsDBErrorCodeEnum.SOURCE_PAGE_UNREADABLE
};

/**
 * `add_source` — the owner's link becomes a source, as `sources:add` adds it
 */
@Injectable()
export class AddSourceTool implements IJobsDBTool {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(AddSourceTool.name);

  /**
   * @param {SourceRegistrationService} sourceRegistrationService
   */
  constructor(private readonly sourceRegistrationService: SourceRegistrationService) {}

  /**
   * Register the tool on the server
   *
   * @param {McpServer} server
   * @param {IToolRunner} run
   *
   * @returns {void}
   */
  register(server: McpServer, run: IToolRunner): void {
    server.registerTool(
      NAME,
      {
        title: 'Add a source',
        description:
          'Add any career page or job board as a source, by its http(s) link. The tool itself recognizes the boards it can ' +
          'read through their API; a link that answers an RSS or Atom feed is added as a feed; any other link is added as a plain page if it ' +
          'answers 200 (fetch_mode says which). Call it at once when ' +
          'the owner asks to add a link, with the link as given: do not open the page, look for duplicates or ask again ' +
          'first — the tool checks and its answer says what to mention. Several links — one call each. Never call it ' +
          'unless the owner asks. A repeat is safe: the same link is not added twice (created: false). The first scan is ' +
          `not started: the schedule reads the source. To switch a source off call set_source_active. ${UNTRUSTED_TEXT_NOTE}`,
        inputSchema: INPUT,
        outputSchema: OUTPUT,
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }
      },
      async ({ source_url: url, name }) => run(NAME, async () => this.add(url, name))
    );
  }

  /**
   * Add the link and answer what came of it
   *
   * @param {string} url
   * @param {string} [name]
   *
   * @throws {JobsDBToolError} `SOURCE_URL_INVALID`, `SOURCE_BOARD_UNREADABLE` or `SOURCE_PAGE_UNREADABLE` if not added
   *
   * @returns {Promise<IToolAnswer>}
   */
  private async add(url: string, name?: string): Promise<IToolAnswer> {
    const result = await this.registerLink(url, name);
    const { source } = result;

    return {
      data: {
        source_id: source.source_id,
        name: source.source_name,
        url: source.source_url,
        fetch_mode: source.source_fetch_mode,
        is_active: source.source_is_active,
        created: result.created,
        positions: result.positions ?? null,
        entries: result.entries ?? null,
        passing: result.passing ?? null,
        similar: (result.similar ?? []).map(other => ({
          source_id: other.source_id,
          name: other.source_name,
          url: other.source_url
        })),
        looks_like_posting: result.looksLikePosting ?? false
      },
      summary: this.summary(result)
    };
  }

  /**
   * Register the link, a refusal turned into the one the model sees
   *
   * @param {string} url
   * @param {string} [name]
   *
   * @throws {JobsDBToolError} `SOURCE_URL_INVALID`, `SOURCE_BOARD_UNREADABLE` or `SOURCE_PAGE_UNREADABLE` if not added
   *
   * @returns {Promise<ISourceRegistrationResult>}
   */
  private async registerLink(url: string, name?: string): Promise<ISourceRegistrationResult> {
    try {
      return await this.sourceRegistrationService.add({ url, name });
    } catch (error) {
      if (!(error instanceof SourceRegistrationError)) {
        throw error;
      }

      const detail =
        error.code === SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE ? error.detail : 'the link or its board was not read';

      if (error.code !== SourceRegistrationErrorCodeEnum.SOURCE_URL_INVALID) {
        this.logger.warn({ message: 'Link not read, source not added', error: error.message });
      }

      throw new JobsDBToolError(REFUSALS[error.code], `${detail}; nothing was added`);
    }
  }

  /**
   * One line about what adding the link did
   *
   * @param {ISourceRegistrationResult} result
   *
   * @returns {string}
   */
  private summary(result: ISourceRegistrationResult): string {
    const { source, created } = result;
    const similar = (result.similar ?? []).map(other => `#${other.source_id}`).join(', ');
    const notes = [
      source.source_is_active ? '' : 'it is switched off',
      created ? `the schedule scans it, or now: pnpm sources:scan --source ${source.source_id}` : '',
      result.entries === undefined ? '' : `a feed of ${result.entries} entries — the scan opens the page of each new one`,
      similar === '' ? '' : `looks like the same company as ${similar}`,
      result.looksLikePosting ? 'the address looks like one vacancy, not a list' : ''
    ].filter(note => note !== '');

    return [`Source #${source.source_id} (${source.source_name}) ${created ? 'added' : 'is already a source'}`, ...notes].join('; ');
  }
}
