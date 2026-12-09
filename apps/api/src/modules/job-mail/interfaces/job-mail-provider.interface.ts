import type { JobMailProviderEnum } from '@job-agent/shared';

import type { JobMailArchiveEnum } from '../enums/job-mail-archive.enum.js';
import type { IJobMailHeaders, IJobMailMessage } from './job-mail-message.interface.js';

/**
 * A mailbox folder. Reading never changes it; the one change is `archive` — a handled e-mail marked as read and moved
 * to the done folder — and only when the folder was opened writable
 */
export interface IJobMailbox {
  /**
   * Headers of the e-mails received since the given moment, newest first, at most `limit`
   *
   * @param {Date} since
   * @param {number} limit
   *
   * @returns {Promise<IJobMailHeaders[]>}
   */
  listHeaders(since: Date, limit: number): Promise<IJobMailHeaders[]>;

  /**
   * Headers of the e-mail of the folder with this key, undefined when the folder has none
   *
   * @param {string} messageKey The `Message-ID` of the e-mail
   *
   * @returns {Promise<IJobMailHeaders | undefined>}
   */
  findByKey(messageKey: string): Promise<IJobMailHeaders | undefined>;

  /**
   * One e-mail with its body
   *
   * @param {IJobMailHeaders} headers Headers this mailbox listed
   *
   * @returns {Promise<IJobMailMessage>}
   */
  fetchMessage(headers: IJobMailHeaders): Promise<IJobMailMessage>;

  /**
   * Mark a handled e-mail as read and move it to the done folder
   *
   * @param {IJobMailHeaders} headers Headers this mailbox listed
   *
   * @returns {Promise<JobMailArchiveEnum>}
   */
  archive(headers: IJobMailHeaders): Promise<JobMailArchiveEnum>;

  /**
   * Paths of every folder of the account
   *
   * @returns {Promise<string[]>}
   */
  listFolders(): Promise<string[]>;

  /**
   * Close the connection; safe to call twice
   *
   * @returns {Promise<void>}
   */
  close(): Promise<void>;
}

/**
 * Port of a mail provider: a new kind of mailbox is a new adapter, the pipeline does not change
 */
export interface IJobMailProvider {
  /**
   * The provider the adapter serves
   *
   * @var {JobMailProviderEnum}
   */
  readonly provider: JobMailProviderEnum;

  /**
   * True when the keys the adapter needs are set
   *
   * @returns {boolean}
   */
  isConfigured(): boolean;

  /**
   * Connect and open the mailbox — for reading only, or writable to archive the handled e-mails
   *
   * @param {boolean} writable
   *
   * @returns {Promise<IJobMailbox>}
   */
  open(writable: boolean): Promise<IJobMailbox>;
}
