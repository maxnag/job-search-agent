import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import type { McpServer } from '@job-agent/mcp';

import { SourceRepository } from '../../search/repositories/source.repository.js';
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
const NAME = 'set_source_active';

/**
 * Input of the tool
 *
 * @type {object}
 */
const INPUT = {
  source_id: z.number().int().positive().describe('Source id, from list_sources or add_source'),
  is_active: z.boolean().describe('true switches the source on, false switches it off')
};

/**
 * Output of the tool
 *
 * @type {object}
 */
const OUTPUT = {
  source_id: z.number().int(),
  name: z.string(),
  url: z.string(),
  is_active: z.boolean(),
  changed: z.boolean().describe('false when the source already was so — nothing is stored')
};

/**
 * `set_source_active` — the owner's switch of a source
 */
@Injectable()
export class SetSourceActiveTool implements IJobsDBTool {
  /**
   * @param {SourceRepository} sourceRepository
   */
  constructor(private readonly sourceRepository: SourceRepository) {}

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
        title: 'Switch a source on or off',
        description:
          'Switch a source on or off. Call it only when the owner asks for it in this conversation. A switched-off source ' +
          'is not scanned by the schedule; its vacancies stay and are no longer updated or closed. Nothing is deleted, and ' +
          `a stop set by the crawler (blocked) is not lifted. A repeat is safe (changed: false). ${UNTRUSTED_TEXT_NOTE}`,
        inputSchema: INPUT,
        outputSchema: OUTPUT,
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
      },
      async ({ source_id: sourceId, is_active: isActive }) => run(NAME, async () => this.switch(sourceId, isActive))
    );
  }

  /**
   * Switch an existing source
   *
   * @param {number} sourceId
   * @param {boolean} isActive
   *
   * @throws {JobsDBToolError} `SOURCE_NOT_FOUND` if there is no such source
   *
   * @returns {Promise<IToolAnswer>}
   */
  private async switch(sourceId: number, isActive: boolean): Promise<IToolAnswer> {
    const before = await this.sourceRepository.findOne(sourceId);
    const changed = before !== undefined && before.source_is_active !== isActive;
    const source = changed ? await this.sourceRepository.setActive(sourceId, isActive) : before;

    if (!source) {
      throw new JobsDBToolError(JobsDBErrorCodeEnum.SOURCE_NOT_FOUND, `There is no source ${sourceId}`);
    }

    return {
      data: {
        source_id: source.source_id,
        name: source.source_name,
        url: source.source_url,
        is_active: source.source_is_active,
        changed
      },
      summary: `Source #${sourceId} (${source.source_name}) ${changed ? 'switched' : 'was already'} ${isActive ? 'on' : 'off'}`
    };
  }
}
