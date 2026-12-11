import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import 'reflect-metadata';

import { JobMailKindEnum, LogLevelEnum, OutOfFundsProviderEnum } from '@job-agent/shared';

import { OutOfFundsService } from '../modules/billing/services/out-of-funds.service.js';
import { senderDomain } from '../modules/job-mail/helpers/job-mail-address.helper.js';
import type {
  IJobMailDoneFolder,
  IJobMailPreview,
  IJobMailPreviewMessage
} from '../modules/job-mail/interfaces/job-mail-preview.interface.js';
import type { IJobMailReadOptions, IJobMailReadSummary } from '../modules/job-mail/interfaces/job-mail-read-summary.interface.js';
import type { IMailReplyPreview } from '../modules/job-mail/interfaces/mail-reply-outcome.interface.js';
import { JobMailReadOrchestrator } from '../modules/job-mail/services/job-mail-read.orchestrator.js';
import { RequestContextService } from '../modules/logging/services/request-context.service.js';
import { paint } from '../modules/report/helpers/terminal-style.helper.js';
import type { TextFormat } from '../modules/report/interfaces/text-format.interface.js';
import type { ILinkCandidate } from '../modules/search/interfaces/link-candidate.interface.js';
import { readCLI } from './helpers/c-l-i-args.helper.js';
import type { ICLISpec } from './helpers/interfaces/c-l-i-spec.interface.js';
import { outOfFundsLine } from './helpers/out-of-funds-line.helper.js';

/**
 * Options and help of the command
 *
 * @type {ICLISpec}
 */
const SPEC: ICLISpec = {
  command: 'job-mail:read',
  summary:
    'Read the mailbox now: the e-mails of the last JOB_MAIL_LOOKBACK_HOURS not read before, the kind of each told by the LLM from its headers; the vacancies of every job alert are screened and queued for extraction, every reply about an application is read and its status written. A handled e-mail is marked as read and moved to JOB_MAIL_IMAP_DONE_MAILBOX.',
  options: [
    {
      name: 'dry-run',
      description: 'Read and classify every e-mail of the window, read before or not, and show the links of the job alerts; store nothing'
    },
    { name: 'hours', value: 'n', description: 'Width of the window in hours instead of JOB_MAIL_LOOKBACK_HOURS', integer: true },
    { name: 'since', value: 'YYYY-MM-DD', description: 'Start of the window: the e-mails received from this day on' },
    {
      name: 'replay',
      description:
        'Read again every e-mail of the window not handled yet, past JOB_MAIL_MAX_MESSAGES; archive the job alerts read before; one Telegram summary instead of a message per reply. Needs --since'
    }
  ],
  examples: [
    { args: '', description: 'Read the new e-mails of the last day, as the schedule does' },
    { args: '--hours 72', description: 'Catch up after the API was off for three days' },
    { args: '--dry-run', description: 'See the kind of every e-mail of the last day and the links of the job alerts' },
    { args: '--dry-run --hours 72', description: 'The same for the last three days' },
    { args: '--replay --since 2026-11-12 --dry-run', description: 'See what reading the mailbox again from a day would find and write' },
    { args: '--replay --since 2026-11-12', description: 'Read the mailbox again from a day, once' }
  ],
  notes: [
    'Needs JOB_MAIL_IMAP_USER and JOB_MAIL_IMAP_PASSWORD (a Gmail app password) in .env. A dry run opens the mailbox read-only and also says whether JOB_MAIL_IMAP_DONE_MAILBOX exists.',
    'The headers of every e-mail go to the LLM, the body of a job alert and of a reply only; a subject is shown here for a job alert only, the query of a link only by its parameter names.',
    'A reply is tied only to an application opened before it came; a reply with none found writes nothing but the Telegram message.',
    'The queued vacancies are extracted by the running API — start it with pnpm api:dev.'
  ]
};

const logger = new Logger('JobMailRead');
const args = readCLI(SPEC);
const hoursValue = args?.values.hours?.[0];
const sinceValue = args?.values.since?.[0];
const replay = args?.flags.has('replay') ?? false;

/**
 * A day as `YYYY-MM-DD`
 *
 * @type {RegExp}
 */
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The start of the window `--since` names, local midnight; null when the value is not a day
 *
 * @param {string} day
 *
 * @returns {Date | null}
 */
function dayStart(day: string): Date | null {
  const start = new Date(`${day}T00:00:00`);

  return DAY_PATTERN.test(day) && !Number.isNaN(start.getTime()) ? start : null;
}

const since = sinceValue === undefined ? undefined : dayStart(sinceValue);
const options: IJobMailReadOptions = {
  hours: hoursValue === undefined ? undefined : +hoursValue,
  since: since ?? undefined,
  replay
};

/**
 * Color of every kind of e-mail
 *
 * @type {Readonly<Record<JobMailKindEnum, TextFormat>>}
 */
const KIND_FORMATS: Readonly<Record<JobMailKindEnum, TextFormat>> = {
  [JobMailKindEnum.JOB_ALERT]: 'green',
  [JobMailKindEnum.RECRUITER]: 'cyan',
  [JobMailKindEnum.OTHER]: 'dim'
};

/**
 * A link with the values of its query left out — they carry the tracking tokens of the account
 *
 * @param {string} url
 *
 * @returns {string}
 */
function maskedURL(url: string): string {
  const parsed = URL.parse(url);

  if (!parsed) {
    return url;
  }

  const query = [...parsed.searchParams.keys()].map(name => name + '=…').join('&');

  return parsed.origin + parsed.pathname + (query ? '?' + query : '');
}

/**
 * One line of a link of a job alert
 *
 * @param {ILinkCandidate} link
 * @param {number} index
 *
 * @returns {string}
 */
function linkLine(link: ILinkCandidate, index: number): string {
  const text = (link.text || paint('dim', '(no text)')) + (link.context ? paint('dim', ` | ${link.context}`) : '');

  const target = paint('dim', '→ ' + maskedURL(link.url));

  return `    [${index}] ${text} ${target}`;
}

/**
 * What a reply says and where it would be written: kind, company, position, the status and the application, or the
 * applications that fitted
 *
 * @param {IMailReplyPreview} preview
 *
 * @returns {string}
 */
function replyLine(preview: IMailReplyPreview): string {
  const { reply, match, status } = preview;
  const named = [reply.company ?? '(no company)', reply.position].filter(Boolean).join(' · ');
  const day = reply.eventDate ? ' ' + paint('bold', reply.eventDate) : '';

  return `    ${reply.kind} ${named}${day} ${replyTarget(match, status)}\n    ${paint('dim', reply.summary)}`;
}

/**
 * Where a reply would be written: the application and its status, the applications that fitted, or none
 *
 * @param {IMailReplyPreview['match']} match
 * @param {IMailReplyPreview['status']} status
 *
 * @returns {string}
 */
function replyTarget(match: IMailReplyPreview['match'], status: IMailReplyPreview['status']): string {
  const { application, fitting } = match;

  if (application) {
    const written = status ? ': ' + status : '';

    return paint('green', `→ application ${application.applicationId} (${application.company} · ${application.title})${written}`);
  }

  if (fitting.length > 0) {
    return paint('yellow', '→ not one: ' + fitting.map(candidate => `${candidate.applicationId} ${candidate.title}`).join('; '));
  }

  return paint('dim', '→ no application');
}

/**
 * The line of the done folder
 *
 * @param {IJobMailDoneFolder} folder
 *
 * @returns {string}
 */
function doneFolderLine(folder: IJobMailDoneFolder): string {
  if (!folder.path) {
    return paint('dim', 'JOB_MAIL_IMAP_DONE_MAILBOX is empty: handled e-mails are only marked as read.');
  }

  if (folder.found) {
    return paint('green', `Done folder "${folder.path}" found.`);
  }

  const similar = folder.similar.length > 0 ? ' Similar: ' + folder.similar.map(path => `"${path}"`).join(', ') + '.' : '';

  return paint('red', `Done folder "${folder.path}" not found on the server.${similar}`);
}

/**
 * The lines of one e-mail: time, kind and sender domain; the subject and the links of a job alert only
 *
 * @param {IJobMailPreviewMessage} message
 *
 * @returns {string[]}
 */
function messageLines(message: IJobMailPreviewMessage): string[] {
  const time = message.headers.receivedAt.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
  const kind = paint(KIND_FORMATS[message.kind], message.kind.padEnd(9));
  const domain = senderDomain(message.headers.senderAddress) || 'unknown';

  if (message.reply) {
    return [`${time} ${kind} ${domain}`, replyLine(message.reply)];
  }

  if (message.kind !== JobMailKindEnum.JOB_ALERT) {
    return [`${time} ${kind} ${domain}`];
  }

  const subject = paint('bold', message.headers.subject || '(no subject)');
  const links = paint('dim', `— ${message.links.length} links`);

  return [`${time} ${kind} ${domain} ${subject} ${links}`, ...message.links.map((link, index) => linkLine(link, index))];
}

/**
 * The report of a reading
 *
 * @param {IJobMailReadSummary} summary
 *
 * @returns {string}
 */
function readReport(summary: IJobMailReadSummary): string {
  const failed = summary.failed > 0 ? paint('red', ', ' + summary.failed + ' failed') : '';
  const created = paint('green', summary.created + ' new');
  const lines = [
    `${summary.mails} e-mails since ${summary.since.toLocaleString('sv-SE')}, ${summary.fresh} read now`,
    `${summary.alerts} job alerts read${failed}`,
    `${summary.positions} positions, ${created}, ${summary.queued} queued for extraction`,
    `${summary.replies} replies read, ${summary.matched} tied to an application, ${summary.statuses} statuses written`,
    `${summary.tied} replies left in the inbox before tied now`,
    `${summary.archived} e-mails archived`
  ];

  return lines.join('\n') + '\n';
}

/**
 * The report of a dry run
 *
 * @param {IJobMailPreview} preview
 *
 * @returns {string}
 */
function report(preview: IJobMailPreview): string {
  const counts = Object.values(JobMailKindEnum).map(kind => `${preview.messages.filter(message => message.kind === kind).length} ${kind}`);
  const header = `${preview.messages.length} e-mails since ${preview.since.toLocaleString('sv-SE')}: ${counts.join(', ')}`;

  return (
    [
      header,
      ...preview.messages.flatMap(message => messageLines(message)),
      doneFolderLine(preview.doneFolder),
      paint('dim', 'Dry run: nothing stored, marked or moved.')
    ].join('\n') + '\n'
  );
}

if (args) {
  const { ScanCLIModule } = await import('./scan-cli.module.js');
  const app = await NestFactory.createApplicationContext(ScanCLIModule.forRoot(LogLevelEnum.WARN), { bufferLogs: true });

  app.useLogger(app.get(PinoLogger));

  await app.get(RequestContextService).run(async () => {
    try {
      const jobMail = app.get(JobMailReadOrchestrator);
      const blocked = await outOfFundsLine(app.get(OutOfFundsService), [OutOfFundsProviderEnum.ANTHROPIC]);

      if (blocked) {
        process.stderr.write(blocked);
        process.exitCode = 1;
      } else if (!jobMail.isEnabled()) {
        process.stderr.write('Job mail is off: set JOB_MAIL_IMAP_USER and JOB_MAIL_IMAP_PASSWORD in .env.\n');
        process.exitCode = 1;
      } else if (since === null) {
        process.stderr.write(`--since takes a day as YYYY-MM-DD, not "${sinceValue}".\n`);
        process.exitCode = 1;
      } else if (replay && since === undefined) {
        process.stderr.write('--replay needs --since: the day to read the mailbox again from.\n');
        process.exitCode = 1;
      } else if (args.flags.has('dry-run')) {
        process.stdout.write(report(await jobMail.preview(options)));
      } else {
        process.stdout.write(readReport(await jobMail.read(options)));
      }
    } catch (error) {
      logger.error(error instanceof Error ? error.message : 'Job mail reading failed');
      process.exitCode = 1;
    } finally {
      await app.close();
    }
  });
}
