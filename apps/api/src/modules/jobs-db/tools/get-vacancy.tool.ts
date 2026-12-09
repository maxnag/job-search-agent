import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import type { McpServer } from '@job-agent/mcp';
import {
  ApplicationStatusEnum,
  RoleFamilyEnum,
  SeniorityLevelEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { toSimilarApplication } from '../../applications/helpers/similar-application.helper.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { JobsDBErrorCodeEnum } from '../enums/jobs-db-error-code.enum.js';
import { JobsDBToolError } from '../errors/jobs-db-tool.error.js';
import { READ_ONLY_TOOL, UNTRUSTED_TEXT_NOTE } from '../helpers/jobs-db-tool.constants.js';
import { isoOrNull } from '../helpers/jobs-db-tool.helper.js';
import type { IJobsDBTool, IToolAnswer } from '../interfaces/jobs-db-tool.interface.js';
import type { IToolRunner } from '../interfaces/tool-runner.interface.js';
import { JobsDBRepository } from '../repositories/jobs-db.repository.js';

/**
 * Name of the tool
 *
 * @type {string}
 */
const NAME = 'get_vacancy';

/**
 * Input of the tool
 *
 * @type {object}
 */
const INPUT = {
  vacancy_id: z.number().int().positive().describe('Vacancy id, as find_vacancies or list_applications return it')
};

/**
 * Output of the tool
 *
 * @type {object}
 */
const OUTPUT = {
  vacancy: z.object({
    vacancy_id: z.number().int(),
    source: z.string(),
    title: z.string(),
    company: z.string(),
    city: z.string().nullable(),
    country: z.string().nullable(),
    work_mode: z.enum(WorkModeEnum).nullable(),
    role_family: z.enum(RoleFamilyEnum).nullable(),
    level: z.enum(SeniorityLevelEnum).nullable(),
    stage: z.enum(VacancyStageEnum),
    skip_reason: z.string().nullable(),
    url: z.string(),
    text_url: z.string().nullable(),
    extraction: z.record(z.string(), z.unknown()).nullable().describe('Fields the LLM extracted from the page; null before extraction'),
    first_seen_at: z.string(),
    last_seen_at: z.string(),
    closed_at: z.string().nullable()
  }),
  verdicts: z
    .array(
      z.object({
        profile: z.string(),
        verdict: z.enum(VacancyMatchVerdictEnum),
        findings: z.array(
          z.object({
            rule: z.string(),
            effect: z.enum(VacancyMatchVerdictEnum).describe('The verdict this finding allows at most'),
            message: z.string()
          })
        ),
        card_sent_at: z.string().nullable()
      })
    )
    .describe('Verdicts of the matching code against the current resume of each profile'),
  actions: z.array(z.object({ kind: z.enum(VacancyActionKindEnum), at: z.string() })).describe("The owner's choices, oldest first"),
  similar_applications: z
    .array(
      z.object({
        application_id: z.number().int(),
        vacancy_id: z.number().int().describe('Open it with get_vacancy to compare the two'),
        title: z.string(),
        company: z.string(),
        url: z.string().describe('Page of that position'),
        applied_at: z.string(),
        status: z.enum(ApplicationStatusEnum)
      })
    )
    .describe(
      'Applications to other vacancies of the same country whose company and title match by words — maybe the same ' +
        'position under another name; empty when none. Only a warning: the owner decides whether it is a duplicate'
    )
};

/**
 * `get_vacancy` — one vacancy in full: the extraction, every finding of every verdict, the owner's choices
 */
@Injectable()
export class GetVacancyTool implements IJobsDBTool {
  /**
   * @param {ApplicationService} applicationService
   * @param {JobsDBRepository} jobsDBRepository
   */
  constructor(
    private readonly applicationService: ApplicationService,
    private readonly jobsDBRepository: JobsDBRepository
  ) {}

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
        title: 'Get a vacancy',
        description:
          'One vacancy in full: the fields extracted from its page, the verdict against the current resume of each ' +
          'profile with every finding of the matching rules, the choices the owner made about it and the applications to ' +
          'other vacancies that may be the same position. Use it to answer ' +
          `"why is this vacancy no_fit" or "what does this position require". ${UNTRUSTED_TEXT_NOTE}`,
        inputSchema: INPUT,
        outputSchema: OUTPUT,
        annotations: READ_ONLY_TOOL
      },
      async ({ vacancy_id: vacancyId }) => run(NAME, async () => this.get(vacancyId))
    );
  }

  /**
   * Read the vacancy, its verdicts, the choices about it and the similar applications
   *
   * @param {number} vacancyId
   *
   * @throws {JobsDBToolError} `VACANCY_NOT_FOUND` if there is no such vacancy
   *
   * @returns {Promise<IToolAnswer>}
   */
  private async get(vacancyId: number): Promise<IToolAnswer> {
    const [vacancy, matches, actions, similar] = await Promise.all([
      this.jobsDBRepository.findVacancy(vacancyId),
      this.jobsDBRepository.findVacancyMatches(vacancyId),
      this.jobsDBRepository.findVacancyActions(vacancyId),
      this.applicationService.findSimilar(vacancyId)
    ]);

    if (!vacancy) {
      throw new JobsDBToolError(JobsDBErrorCodeEnum.VACANCY_NOT_FOUND, `There is no vacancy ${vacancyId}`);
    }

    const output: z.output<z.ZodObject<typeof OUTPUT>> = {
      vacancy: {
        vacancy_id: vacancy.vacancyId,
        source: vacancy.sourceName,
        title: vacancy.title,
        company: vacancy.company,
        city: vacancy.city,
        country: vacancy.country,
        work_mode: vacancy.workMode,
        role_family: vacancy.roleFamily,
        level: vacancy.level,
        stage: vacancy.stage,
        skip_reason: vacancy.skipReason,
        url: vacancy.url,
        text_url: vacancy.textURL,
        extraction: vacancy.data,
        first_seen_at: vacancy.firstSeenAt.toISOString(),
        last_seen_at: vacancy.lastSeenAt.toISOString(),
        closed_at: isoOrNull(vacancy.closedAt)
      },
      verdicts: matches.map(match => ({
        profile: match.profileName,
        verdict: match.verdict,
        findings: match.reasons.map(reason => ({ rule: reason.rule, effect: reason.effect, message: reason.message })),
        card_sent_at: isoOrNull(match.notifiedAt)
      })),
      actions: actions.map(action => ({ kind: action.kind, at: action.at.toISOString() })),
      similar_applications: similar.map(toSimilarApplication)
    };

    return { data: output, summary: `Vacancy ${vacancyId}: ${vacancy.title} at ${vacancy.company}, ${vacancy.stage}` };
  }
}
