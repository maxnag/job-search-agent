import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import 'reflect-metadata';

import { LogLevelEnum, OutOfFundsProviderEnum } from '@job-agent/shared';

import { OutOfFundsService } from '../modules/billing/services/out-of-funds.service.js';
import type { ICandidateCheckSummary } from '../modules/discovery/interfaces/candidate-check-summary.interface.js';
import type { IDiscoveryProgress } from '../modules/discovery/interfaces/discovery-progress.interface.js';
import { CandidateCheckOrchestrator } from '../modules/discovery/services/candidate-check.orchestrator.js';
import { RequestContextService } from '../modules/logging/services/request-context.service.js';
import { paint } from '../modules/report/helpers/terminal-style.helper.js';
import { readCLI } from './helpers/c-l-i-args.helper.js';
import type { ICLISpec } from './helpers/interfaces/c-l-i-spec.interface.js';
import { outOfFundsLine } from './helpers/out-of-funds-line.helper.js';

/**
 * Options and help of the command
 *
 * @type {ICLISpec}
 */
const SPEC: ICLISpec = {
  command: 'sources:recheck',
  summary:
    'Read again the known company boards with no fitting position and the ones not read yet, and offer those with a fitting position as Telegram cards.',
  options: [{ name: 'dry-run', description: 'Read the boards and let the LLM read the new titles, but store nothing and queue no card' }],
  examples: [
    { args: '--dry-run', description: 'See which boards a check would offer' },
    { args: '', description: 'Offer the boards that fit now as cards: Add as a source / Ignore' }
  ],
  notes: [
    'Uses the public APIs of the applicant tracking systems — no Brave key needed. The running API does the same on CANDIDATE_CHECK_CRON.',
    'Cards are sent by the running API (pnpm api:dev).'
  ]
};

const logger = new Logger('SourcesRecheck');
const args = readCLI(SPEC);
const dryRun = args?.flags.has('dry-run') ?? false;

/**
 * A progress line on stderr — the report itself goes to stdout
 *
 * @param {IDiscoveryProgress} progress
 *
 * @returns {void}
 */
function showProgress(progress: IDiscoveryProgress): void {
  process.stderr.write(paint('dim', `board ${progress.done}/${progress.total}: ${progress.board ?? ''}\n`));
}

/**
 * The report of a check: the totals, then the boards that fit now, the most matching first
 *
 * @param {ICandidateCheckSummary} summary
 *
 * @returns {string}
 */
function report(summary: ICandidateCheckSummary): string {
  const totals = [
    `${summary.boards} boards to check, ${summary.read} read, ${summary.failed} failed, ${summary.skipped} left for the next check`,
    `${summary.asked} new positions read by the LLM, ${summary.proposed.length} boards fit now`
  ];
  const boards = [...summary.proposed]
    .sort((left, right) => right.matching - left.matching)
    .map(board => `${paint('bold', board.company)} (${board.kind} ${board.board}): ${board.matching} of ${board.positions} positions fit`);
  const footer = dryRun
    ? paint('dim', 'Dry run: nothing stored, no card queued.')
    : paint('cyan', `${summary.cards} cards queued for Telegram; more come once the open ones are decided.`);

  return [...totals, ...boards, footer].join('\n') + '\n';
}

if (args) {
  const { ScanCLIModule } = await import('./scan-cli.module.js');
  const app = await NestFactory.createApplicationContext(ScanCLIModule.forRoot(LogLevelEnum.WARN), { bufferLogs: true });

  app.useLogger(app.get(PinoLogger));

  await app.get(RequestContextService).run(async () => {
    try {
      const blocked = await outOfFundsLine(app.get(OutOfFundsService), [OutOfFundsProviderEnum.ANTHROPIC]);

      if (blocked) {
        process.stderr.write(blocked);
        process.exitCode = 1;
      } else {
        process.stdout.write(report(await app.get(CandidateCheckOrchestrator).check(dryRun, showProgress)));
      }
    } catch (error) {
      logger.error(error instanceof Error ? error.message : 'Candidate check failed');
      process.exitCode = 1;
    } finally {
      await app.close();
    }
  });
}
