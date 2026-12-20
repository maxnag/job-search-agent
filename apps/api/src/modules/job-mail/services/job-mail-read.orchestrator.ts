import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';

import { JobMailKindEnum, JobMailMessageStatusEnum, SourceFetchModeEnum, VacancyStageEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { PipelineMetrics } from '../../metrics/services/pipeline.metrics.js';
import { toJobError } from '../../queues/helpers/job-error.helper.js';
import { listingSkipReason } from '../../search/helpers/listing-filter.helper.js';
import { extractLinkCandidates } from '../../search/helpers/listing-page.helper.js';
import { planListingScan } from '../../search/helpers/listing-scan.helper.js';
import type { ILinkCandidate } from '../../search/interfaces/link-candidate.interface.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { ListingExtractionService } from '../../search/services/listing-extraction.service.js';
import { ProfilePreferencesService } from '../../search/services/profile-preferences.service.js';
import { vacancyDedupKey } from '../../vacancies/helpers/vacancy-key.helper.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { JobMailArchiveEnum } from '../enums/job-mail-archive.enum.js';
import { jobAlertCandidate, jobAlertCards, withCardNames } from '../helpers/job-alert-text.helper.js';
import { senderDomain } from '../helpers/job-mail-address.helper.js';
import { jobMailLinks } from '../helpers/job-mail-link.helper.js';
import type { IJobAlertCard } from '../interfaces/job-alert-card.interface.js';
import type { IJobMailKnown } from '../interfaces/job-mail-known.interface.js';
import type { JobMailMessageInsertType } from '../interfaces/job-mail-message-row.interface.js';
import type { IJobMailHeaders, IJobMailMessage } from '../interfaces/job-mail-message.interface.js';
import type { IJobMailDoneFolder, IJobMailPreview, IJobMailPreviewMessage } from '../interfaces/job-mail-preview.interface.js';
import type { IJobMailProvider, IJobMailbox } from '../interfaces/job-mail-provider.interface.js';
import type { IJobMailReadOptions, IJobMailReadSummary } from '../interfaces/job-mail-read-summary.interface.js';
import type { IMailReplyOutcome } from '../interfaces/mail-reply-outcome.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { JobMailProviderRegistry } from './job-mail-provider.registry.js';
import { JobMailTriageService } from './job-mail-triage.service.js';
import { MailReplyDecisionService } from './mail-reply-decision.service.js';
import { MailReplyOrchestrator } from './mail-reply.orchestrator.js';

/**
 * Milliseconds in an hour
 *
 * @type {number}
 */
const HOUR_MS = 60 * 60 * 1000;

/**
 * Base the links of an e-mail are resolved against — an e-mail has no address of its own, so only absolute links count
 *
 * @type {string}
 */
const JOB_MAIL_BASE_URL = 'about:blank';

/**
 * Scheme of the source of a sender domain: `mailto:@<domain>`
 *
 * @type {string}
 */
const SOURCE_URL_PREFIX = 'mailto:@';

/**
 * Domain recorded for a sender without an address
 *
 * @type {string}
 */
const UNKNOWN_DOMAIN = 'unknown';

/**
 * The links of a job alert the LLM classifies, and the cards of its plain text they were built from
 */
interface IAlertLinks {
  /**
   * Links to classify
   *
   * @var {ILinkCandidate[]}
   */
  readonly candidates: ILinkCandidate[];

  /**
   * Cards of the plain text; undefined when the links come from the HTML body
   *
   * @var {ReadonlyArray<IJobAlertCard> | undefined}
   */
  readonly cards: readonly IJobAlertCard[] | undefined;
}

/**
 * A job alert with the source of its sender domain
 */
interface IJobAlert {
  /**
   * Headers of the e-mail
   *
   * @var {IJobMailHeaders}
   */
  readonly headers: IJobMailHeaders;

  /**
   * Source of the sender domain
   *
   * @var {SourceRowType}
   */
  readonly source: SourceRowType;
}

/**
 * What one job alert wrote
 */
interface IAlertResult {
  /**
   * Row of the e-mail
   *
   * @var {JobMailMessageInsertType}
   */
  readonly row: JobMailMessageInsertType;

  /**
   * Vacancies queued for extraction
   *
   * @var {number}
   */
  readonly queued: number;
}

/**
 * The e-mails of one reading to read, by kind
 */
interface ITriaged {
  /**
   * Job alerts with their sources
   *
   * @var {IJobAlert[]}
   */
  readonly alerts: IJobAlert[];

  /**
   * Replies about applications
   *
   * @var {IJobMailHeaders[]}
   */
  readonly replies: IJobMailHeaders[];
}

/**
 * Whether an e-mail needs no reading: read before at all — or, by a replay, handled as a job alert or a reply, or a
 * reply left for the owner or set aside: a replay never changes what the owner decides
 *
 * @param {IJobMailKnown | undefined} known
 * @param {boolean} replay
 *
 * @returns {boolean}
 */
function isHandled(known: IJobMailKnown | undefined, replay: boolean): boolean {
  if (!known) {
    return false;
  }

  return (
    !replay ||
    known.status === JobMailMessageStatusEnum.UNMATCHED ||
    known.status === JobMailMessageStatusEnum.DISMISSED ||
    (known.status === JobMailMessageStatusEnum.PROCESSED &&
      (known.kind === JobMailKindEnum.JOB_ALERT || known.kind === JobMailKindEnum.RECRUITER))
  );
}

/**
 * Reads the mailbox: the e-mails of the last `JOB_MAIL_LOOKBACK_MS` not read before, their kind told by the LLM from
 * the headers; only a job alert and a reply about an application have their body fetched. The links of a job alert are
 * read like a listing — the LLM picks the vacancies by number, code screens them by the profiles —, and the new
 * vacancies go to the extraction; a job alert closes nothing, it is never the whole list. A reply goes to
 * `MailReplyOrchestrator`. A handled job alert or reply is marked as read and moved to the done folder; a reply tied
 * to no single application stays in the inbox, unread. Every reading tries those replies again, and archives the ones
 * decided since
 */
@Injectable()
export class JobMailReadOrchestrator {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(JobMailReadOrchestrator.name);

  /**
   * @param {JobMailTriageService} jobMailTriageService
   * @param {MailReplyOrchestrator} mailReplyOrchestrator
   * @param {MailReplyDecisionService} mailReplyDecisionService
   * @param {ListingExtractionService} listingExtractionService
   * @param {ProfilePreferencesService} profilePreferencesService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {JobMailMessageRepository} jobMailMessageRepository
   * @param {SourceRepository} sourceRepository
   * @param {VacancyRepository} vacancyRepository
   * @param {JobMailProviderRegistry} jobMailProviderRegistry
   * @param {ConfigService<IEnv, true>} configService
   * @param {PipelineMetrics} [pipelineMetrics] Absent in a command
   */
  constructor(
    private readonly jobMailTriageService: JobMailTriageService,
    private readonly mailReplyOrchestrator: MailReplyOrchestrator,
    private readonly mailReplyDecisionService: MailReplyDecisionService,
    private readonly listingExtractionService: ListingExtractionService,
    private readonly profilePreferencesService: ProfilePreferencesService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly jobMailMessageRepository: JobMailMessageRepository,
    private readonly sourceRepository: SourceRepository,
    private readonly vacancyRepository: VacancyRepository,
    private readonly jobMailProviderRegistry: JobMailProviderRegistry,
    private readonly configService: ConfigService<IEnv, true>,
    @Optional() private readonly pipelineMetrics?: PipelineMetrics
  ) {}

  /**
   * True when the provider of `JOB_MAIL_PROVIDER` has its keys
   *
   * @returns {boolean}
   */
  isEnabled(): boolean {
    return this.provider().isConfigured();
  }

  /**
   * Read the e-mails of the window not read before — or, by a replay, every one not handled yet; also queue again the
   * vacancies whose description is due to be looked up again. A handled job alert or reply is archived
   *
   * @param {IJobMailReadOptions} [options]
   *
   * @throws {Error} `JOB_MAIL_NOT_CONFIGURED`, `JOB_MAIL_AUTH_FAILED` or `JOB_MAIL_CONNECTION_FAILED` from the provider
   * @throws {Error} A transient LLM, mailbox or database error — the e-mails recorded so far are not read again
   *
   * @returns {Promise<IJobMailReadSummary>}
   */
  async read(options: IJobMailReadOptions = {}): Promise<IJobMailReadSummary> {
    const since = options.since ?? this.windowStart(options.hours);
    const replay = options.replay ?? false;
    const jobMailbox = await this.provider().open(true);

    try {
      const headers = await jobMailbox.listHeaders(since, replay ? Number.MAX_SAFE_INTEGER : this.maxMessages());
      const known = await this.jobMailMessageRepository.findKnown(headers.map(jobMail => jobMail.messageKey));
      const fresh = headers.filter(jobMail => !isHandled(known.get(jobMail.messageKey), replay));
      const { alerts, replies } = await this.triage(fresh);
      const profiles = alerts.length > 0 ? await this.profilePreferencesService.findAll() : [];
      const results: IAlertResult[] = [];
      const outcomes: IMailReplyOutcome[] = [];
      let archived = 0;

      for (const alert of alerts) {
        const result = (await this.isSwitchedOff(alert)) ? this.ignoredAlert(alert) : await this.readAlert(jobMailbox, alert, profiles);

        await this.jobMailMessageRepository.save(result.row);
        results.push(result);
        archived +=
          result.row.job_mail_message_status === JobMailMessageStatusEnum.PROCESSED ? await this.archive(jobMailbox, alert.headers) : 0;
      }

      for (const reply of replies) {
        const outcome = await this.mailReplyOrchestrator.read({
          jobMailbox,
          headers: reply,
          row: this.row(reply, JobMailKindEnum.RECRUITER, JobMailMessageStatusEnum.PROCESSED),
          replay
        });

        outcomes.push(outcome);
        archived += outcome.archive ? await this.archive(jobMailbox, reply) : 0;
      }

      const tied = await this.mailReplyDecisionService.retryUnmatched(replay);

      archived += await this.archiveDecidedReplies(jobMailbox);

      if (replay) {
        archived += await this.archiveHandledAlerts(jobMailbox, headers, known);
      }

      const summary: IJobMailReadSummary = {
        since,
        mails: headers.length,
        fresh: fresh.length,
        alerts: results.filter(result => result.row.job_mail_message_status === JobMailMessageStatusEnum.PROCESSED).length,
        failed:
          results.filter(result => result.row.job_mail_message_status === JobMailMessageStatusEnum.FAILED).length +
          outcomes.filter(outcome => !outcome.processed).length,
        positions: results.reduce((sum, result) => sum + (result.row.job_mail_message_positions ?? 0), 0),
        created: results.reduce((sum, result) => sum + (result.row.job_mail_message_created ?? 0), 0),
        queued: results.reduce((sum, result) => sum + result.queued, 0),
        replies: outcomes.filter(outcome => outcome.processed).length,
        matched: outcomes.filter(outcome => outcome.matched).length,
        statuses: outcomes.filter(outcome => outcome.status !== null).length,
        tied,
        archived
      };

      if (replay) {
        await this.pipelineEventsService.mailReplayed({
          replies: summary.replies,
          events: summary.statuses,
          unmatched: summary.replies - summary.matched
        });
      }

      this.logger.log({ message: 'Job mail read', replay, ...summary });

      return summary;
    } finally {
      await jobMailbox.close();
    }
  }

  /**
   * A dry run: the e-mails of the window with their kind, the links of every job alert as the LLM would see them, what
   * every reply says and the application it would be written to, and whether the done folder exists; nothing is
   * stored, marked or moved, e-mails read before are listed too
   *
   * @param {IJobMailReadOptions} [options]
   *
   * @throws {Error} `JOB_MAIL_NOT_CONFIGURED`, `JOB_MAIL_AUTH_FAILED` or `JOB_MAIL_CONNECTION_FAILED` from the provider
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM error
   *
   * @returns {Promise<IJobMailPreview>}
   */
  async preview(options: IJobMailReadOptions = {}): Promise<IJobMailPreview> {
    const since = options.since ?? this.windowStart(options.hours);
    const jobMailbox = await this.provider().open(false);

    try {
      const headers = await jobMailbox.listHeaders(since, options.replay ? Number.MAX_SAFE_INTEGER : this.maxMessages());
      const kinds = await this.classify(headers);
      const messages: IJobMailPreviewMessage[] = [];

      for (const [index, jobMail] of headers.entries()) {
        const kind = kinds[index] ?? JobMailKindEnum.JOB_ALERT;
        const links =
          kind === JobMailKindEnum.JOB_ALERT ? this.alertLinks(await jobMailbox.fetchMessage(jobMail), jobMail.providerId).candidates : [];
        const reply = kind === JobMailKindEnum.RECRUITER ? await this.mailReplyOrchestrator.preview(jobMailbox, jobMail) : null;

        messages.push({ headers: jobMail, kind, links, reply });
      }

      this.logger.log({
        message: 'Job mailbox previewed',
        job_mails: messages.length,
        alerts: messages.filter(message => message.kind === JobMailKindEnum.JOB_ALERT).length,
        replies: messages.filter(message => message.kind === JobMailKindEnum.RECRUITER).length
      });

      return { since, messages, doneFolder: await this.doneFolder(jobMailbox) };
    } finally {
      await jobMailbox.close();
    }
  }

  /**
   * The kind of each e-mail: the LLM tells it by the headers, then code takes an `other` e-mail for a reply when its
   * sender writes for the company of an application opened before it — or within a day after it
   *
   * @param {readonly IJobMailHeaders[]} jobMails
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM error
   *
   * @returns {Promise<JobMailKindEnum[]>} Kinds, in the order of the e-mails
   */
  private async classify(jobMails: readonly IJobMailHeaders[]): Promise<JobMailKindEnum[]> {
    const kinds = await this.jobMailTriageService.classify(jobMails);
    const others = jobMails.filter((_, index) => kinds[index] === JobMailKindEnum.OTHER);
    const applications = await this.mailReplyDecisionService.companyApplications(others);
    const byMail = new Map(others.map((jobMail, index) => [jobMail, applications[index] ?? null]));

    return jobMails.map((jobMail, index) => {
      const applicationId = byMail.get(jobMail) ?? null;

      if (applicationId === null) {
        return kinds[index] ?? JobMailKindEnum.JOB_ALERT;
      }

      this.logger.debug({
        message: 'Job mail kind corrected by an application',
        provider_id: jobMail.providerId,
        application_id: applicationId
      });

      return JobMailKindEnum.RECRUITER;
    });
  }

  /**
   * Classify the e-mails and record every one that is neither a job alert nor a reply to read — any other kind, or the
   * alert of a source the owner switched off — so none is classified twice
   *
   * @param {readonly IJobMailHeaders[]} fresh
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM error
   *
   * @returns {Promise<ITriaged>} The job alerts to read, with the source of each, and the replies to read
   */
  private async triage(fresh: readonly IJobMailHeaders[]): Promise<ITriaged> {
    const kinds = await this.classify(fresh);
    const ignored: JobMailMessageInsertType[] = [];
    const alerts: IJobAlert[] = [];
    const replies: IJobMailHeaders[] = [];

    for (const [index, headers] of fresh.entries()) {
      const kind = kinds[index] ?? JobMailKindEnum.JOB_ALERT;

      this.pipelineMetrics?.recordMail(kind);

      if (kind === JobMailKindEnum.RECRUITER) {
        replies.push(headers);

        continue;
      }

      if (kind !== JobMailKindEnum.JOB_ALERT) {
        ignored.push(this.row(headers, kind, JobMailMessageStatusEnum.IGNORED));

        continue;
      }

      const source = await this.alertSource(headers);

      if (source.source_is_active) {
        alerts.push({ headers, source });
      } else {
        ignored.push(this.ignoredAlert({ headers, source }).row);
      }
    }

    for (const row of ignored) {
      await this.jobMailMessageRepository.save(row);
    }

    return { alerts, replies };
  }

  /**
   * Archive a handled e-mail; a refusal is a warning — the e-mail stays where it is and is not read again
   *
   * @param {IJobMailbox} jobMailbox
   * @param {IJobMailHeaders} headers
   *
   * @returns {Promise<number>} 1 when it was archived, 0 otherwise
   */
  private async archive(jobMailbox: IJobMailbox, headers: IJobMailHeaders): Promise<number> {
    try {
      const archived = await jobMailbox.archive(headers);

      if (archived === JobMailArchiveEnum.SEEN_NO_MOVE) {
        this.logger.warn({ message: 'Job mail not moved: the server has no MOVE', provider_id: headers.providerId });
      }

      return 1;
    } catch (error) {
      this.logger.warn({ message: 'Job mail not archived', provider_id: headers.providerId, code: (error as Error).message.split(':')[0] });

      return 0;
    }
  }

  /**
   * Archive the replies decided after they were left in the inbox — found by their `Message-ID`, wherever they are in
   * time. One no longer in the folder, or without a `Message-ID` to find it by, is left as it is
   *
   * @param {IJobMailbox} jobMailbox
   *
   * @returns {Promise<number>}
   */
  private async archiveDecidedReplies(jobMailbox: IJobMailbox): Promise<number> {
    const fallbackPrefix = `${this.configService.get('JOB_MAIL_PROVIDER', { infer: true })}:`;
    let archived = 0;

    for (const due of await this.jobMailMessageRepository.findArchiveDue()) {
      const headers = due.messageKey.startsWith(fallbackPrefix) ? undefined : await jobMailbox.findByKey(due.messageKey);
      const done = headers ? await this.archive(jobMailbox, headers) : 0;

      if (!headers || done > 0) {
        await this.jobMailMessageRepository.clearArchiveDue(due.jobMailMessageId);
      }

      archived += done;
    }

    return archived;
  }

  /**
   * Archive the job alerts of the window read before and still in the folder
   *
   * @param {IJobMailbox} jobMailbox
   * @param {readonly IJobMailHeaders[]} headers
   * @param {ReadonlyMap<string, IJobMailKnown>} known
   *
   * @returns {Promise<number>}
   */
  private async archiveHandledAlerts(
    jobMailbox: IJobMailbox,
    headers: readonly IJobMailHeaders[],
    known: ReadonlyMap<string, IJobMailKnown>
  ): Promise<number> {
    let archived = 0;

    for (const jobMail of headers) {
      const row = known.get(jobMail.messageKey);

      if (row?.kind === JobMailKindEnum.JOB_ALERT && row.status === JobMailMessageStatusEnum.PROCESSED) {
        archived += await this.archive(jobMailbox, jobMail);
      }
    }

    return archived;
  }

  /**
   * The done folder and whether the server has it; when it does not, the paths that look like it
   *
   * @param {IJobMailbox} jobMailbox
   *
   * @returns {Promise<IJobMailDoneFolder>}
   */
  private async doneFolder(jobMailbox: IJobMailbox): Promise<IJobMailDoneFolder> {
    const path = this.configService.get('JOB_MAIL_IMAP_DONE_MAILBOX', { infer: true }) ?? null;

    if (!path) {
      return { path: null, found: false, similar: [] };
    }

    const folders = await jobMailbox.listFolders();
    const wanted = path.toLowerCase();
    const leaf = wanted.split('/').at(-1) ?? wanted;

    return {
      path,
      found: folders.includes(path),
      similar: folders.filter(folder => folder !== path && (folder.toLowerCase() === wanted || folder.toLowerCase().includes(leaf)))
    };
  }

  /**
   * Most e-mails one reading lists, `JOB_MAIL_MAX_MESSAGES` — a replay lists them all
   *
   * @returns {number}
   */
  private maxMessages(): number {
    return this.configService.get('JOB_MAIL_MAX_MESSAGES', { infer: true });
  }

  /**
   * Whether the sender of a job alert was switched off since the e-mails were classified
   *
   * @param {IJobAlert} alert
   *
   * @returns {Promise<boolean>}
   */
  private async isSwitchedOff(alert: IJobAlert): Promise<boolean> {
    const source = await this.sourceRepository.findOne(alert.source.source_id);

    return source !== undefined && !source.source_is_active;
  }

  /**
   * What a job alert of a switched-off sender writes: the e-mail recorded as ignored
   *
   * @param {IJobAlert} alert
   *
   * @returns {IAlertResult}
   */
  private ignoredAlert(alert: IJobAlert): IAlertResult {
    return {
      row: { ...this.row(alert.headers, JobMailKindEnum.JOB_ALERT, JobMailMessageStatusEnum.IGNORED), source_id: alert.source.source_id },
      queued: 0
    };
  }

  /**
   * Read one job alert; a permanent failure is recorded as `failed`, a transient one is passed on and the alert is read
   * again on the next attempt
   *
   * @param {IJobMailbox} jobMailbox
   * @param {IJobAlert} alert
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @throws {Error} A transient LLM, mailbox or database error
   *
   * @returns {Promise<IAlertResult>}
   */
  private async readAlert(jobMailbox: IJobMailbox, alert: IJobAlert, profiles: readonly IProfilePreferencesEntry[]): Promise<IAlertResult> {
    try {
      return await this.processAlert(jobMailbox, alert, profiles);
    } catch (error) {
      if (!(toJobError(error) instanceof UnrecoverableError)) {
        throw error;
      }

      const code = (error as Error).message.split(':')[0] ?? 'UNKNOWN';

      this.logger.warn({ message: 'Job alert failed', provider_id: alert.headers.providerId, code });

      return {
        row: {
          ...this.row(alert.headers, JobMailKindEnum.JOB_ALERT, JobMailMessageStatusEnum.FAILED),
          source_id: alert.source.source_id,
          job_mail_message_error: code
        },
        queued: 0
      };
    }
  }

  /**
   * Fetch a job alert, pick and screen its vacancies, write them and queue the extraction of the new ones
   *
   * @param {IJobMailbox} jobMailbox
   * @param {IJobAlert} alert
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @returns {Promise<IAlertResult>}
   */
  private async processAlert(
    jobMailbox: IJobMailbox,
    alert: IJobAlert,
    profiles: readonly IProfilePreferencesEntry[]
  ): Promise<IAlertResult> {
    const message = await jobMailbox.fetchMessage(alert.headers);
    const { candidates, cards } = this.alertLinks(message, alert.headers.providerId);
    const classified =
      candidates.length > 0
        ? (await this.listingExtractionService.classify(alert.source.source_url, candidates, undefined, false)).positions
        : [];
    const listed = cards ? withCardNames(classified, cards) : classified;
    const positions = listed.map(position => ({ ...position, skipReason: listingSkipReason(position, profiles) }));
    const known = await this.vacancyRepository.findKnown(
      positions.map(position => position.url),
      positions.map(position => vacancyDedupKey(position.company, position.title))
    );
    const now = new Date();
    const recheckBefore = new Date(now.getTime() - this.configService.get('VACANCY_RECHECK_MS', { infer: true }));
    const plan = planListingScan({ sourceId: alert.source.source_id, positions, gaps: [], known, open: [], now, recheckBefore });
    const result = await this.vacancyRepository.applyScan(plan);
    const extractIds = [...result.created, ...result.updated]
      .filter(vacancy => vacancy.stage === VacancyStageEnum.LISTED)
      .map(vacancy => vacancy.vacancyId);
    const queued = [...new Set([...extractIds, ...plan.recheckIds])];

    await this.pipelineEventsService.queueExtraction(queued, { sourceId: alert.source.source_id });
    this.logger.debug({
      message: 'Job alert read',
      provider_id: alert.headers.providerId,
      source_id: alert.source.source_id,
      links: candidates.length,
      positions: positions.length,
      created: result.created.length
    });

    return {
      row: {
        ...this.row(alert.headers, JobMailKindEnum.JOB_ALERT, JobMailMessageStatusEnum.PROCESSED),
        source_id: alert.source.source_id,
        job_mail_message_links: candidates.length,
        job_mail_message_positions: positions.length,
        job_mail_message_created: result.created.length
      },
      queued: queued.length
    };
  }

  /**
   * The source of the sender domain of a job alert — found, or created on its first alert
   *
   * @param {IJobMailHeaders} headers
   *
   * @throws {Error} `JOB_MAIL_SOURCE_NOT_CREATED` if the source is neither found nor created
   *
   * @returns {Promise<SourceRowType>}
   */
  private async alertSource(headers: IJobMailHeaders): Promise<SourceRowType> {
    const domain = senderDomain(headers.senderAddress) || UNKNOWN_DOMAIN;
    const url = `${SOURCE_URL_PREFIX}${domain}`;
    const known = await this.sourceRepository.findByURL(url);

    if (known) {
      return known;
    }

    const created =
      (await this.sourceRepository.create({ source_name: domain, source_url: url, source_fetch_mode: SourceFetchModeEnum.JOB_MAIL })) ??
      (await this.sourceRepository.findByURL(url));

    if (!created) {
      throw new Error(`JOB_MAIL_SOURCE_NOT_CREATED: ${url}`);
    }

    this.logger.log({ message: 'Job mail source created', source_id: created.source_id, domain });

    return created;
  }

  /**
   * The row of an e-mail read
   *
   * @param {IJobMailHeaders} headers
   * @param {JobMailKindEnum} kind
   * @param {JobMailMessageStatusEnum} status
   *
   * @returns {JobMailMessageInsertType}
   */
  private row(headers: IJobMailHeaders, kind: JobMailKindEnum, status: JobMailMessageStatusEnum): JobMailMessageInsertType {
    return {
      job_mail_message_key: headers.messageKey,
      job_mail_message_provider: this.configService.get('JOB_MAIL_PROVIDER', { infer: true }),
      job_mail_message_provider_id: headers.providerId,
      job_mail_message_sender_domain: senderDomain(headers.senderAddress) || UNKNOWN_DOMAIN,
      job_mail_message_received_at: headers.receivedAt,
      job_mail_message_kind: kind,
      job_mail_message_status: status
    };
  }

  /**
   * The links of a job alert the LLM classifies: its cards from the plain text when it has them, with the cards to take
   * the title and the company from; the links of the HTML body otherwise
   *
   * @param {IJobMailMessage} message
   * @param {string} providerId
   *
   * @returns {IAlertLinks}
   */
  private alertLinks(message: IJobMailMessage, providerId: string): IAlertLinks {
    const cards = this.textCards(message, providerId);

    return { candidates: cards ? cards.map(jobAlertCandidate) : jobMailLinks(this.links(message)), cards };
  }

  /**
   * The vacancy cards of the plain text of a job alert; undefined when the text has none, or has a block that does not
   * match the format — then the HTML body is read instead, and the mismatch is logged so a change of the format shows
   *
   * @param {IJobMailMessage} message
   * @param {string} providerId
   *
   * @returns {ReadonlyArray<IJobAlertCard> | undefined}
   */
  private textCards(message: IJobMailMessage, providerId: string): readonly IJobAlertCard[] | undefined {
    if (!message.text) {
      return undefined;
    }

    const { cards, malformed } = jobAlertCards(message.text);

    if (malformed > 0) {
      this.logger.warn({
        message: 'Job alert text not in the card format, the HTML body is read',
        provider_id: providerId,
        cards: cards.length,
        malformed
      });

      return undefined;
    }

    return cards.length > 0 ? cards : undefined;
  }

  /**
   * Links of the HTML body of an e-mail; a job alert without HTML has none to pick
   *
   * @param {IJobMailMessage} message
   *
   * @returns {ILinkCandidate[]}
   */
  private links(message: IJobMailMessage): ILinkCandidate[] {
    if (!message.html) {
      return [];
    }

    return extractLinkCandidates(message.html, JOB_MAIL_BASE_URL, this.configService.get('LISTING_MAX_LINKS', { infer: true })).candidates;
  }

  /**
   * Start of the window
   *
   * @param {number} [hours] Width of the window in hours, `JOB_MAIL_LOOKBACK_MS` by default
   *
   * @returns {Date}
   */
  private windowStart(hours?: number): Date {
    const widthMs = hours === undefined ? this.configService.get('JOB_MAIL_LOOKBACK_MS', { infer: true }) : hours * HOUR_MS;

    return new Date(Date.now() - widthMs);
  }

  /**
   * Adapter of `JOB_MAIL_PROVIDER`
   *
   * @returns {IJobMailProvider}
   */
  private provider(): IJobMailProvider {
    return this.jobMailProviderRegistry.findOne(this.configService.get('JOB_MAIL_PROVIDER', { infer: true }));
  }
}
