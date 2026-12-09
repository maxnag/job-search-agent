import type { FetchMessageObject, ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

import { JobMailProviderEnum } from '@job-agent/shared';

import { JobMailArchiveEnum } from '../enums/job-mail-archive.enum.js';
import { jobMailMessageKey } from '../helpers/job-mail-address.helper.js';
import type { IIMAPJobMailboxOptions } from '../interfaces/i-m-a-p-job-mailbox-options.interface.js';
import type { IJobMailHeaders, IJobMailMessage } from '../interfaces/job-mail-message.interface.js';
import type { IJobMailbox } from '../interfaces/job-mail-provider.interface.js';

/**
 * Milliseconds in a day — the server searches by date, so the search starts a day early and code cuts the hours
 *
 * @type {number}
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Separator of the `UIDVALIDITY` and the `UID` in a provider id
 *
 * @type {string}
 */
const PROVIDER_ID_SEPARATOR = ':';

/**
 * Capability of the server to move an e-mail in one command
 *
 * @type {string}
 */
const MOVE_CAPABILITY = 'MOVE';

/**
 * Header an e-mail is found by when it was read before
 *
 * @type {string}
 */
const MESSAGE_ID_HEADER = 'Message-ID';

/**
 * Flag of an e-mail the owner has seen
 *
 * @type {string}
 */
const SEEN_FLAG = String.raw`\Seen`;

/**
 * A mailbox folder over IMAP. Every header and body is fetched by `BODY.PEEK`, so reading never marks an e-mail as
 * read. The one command that changes the mailbox is `archive`: the `\Seen` flag, then `MOVE` to the done folder — only
 * on a folder opened by `SELECT`; one opened by `EXAMINE` refuses it. Nothing is ever deleted, sent or flagged otherwise
 */
export class IMAPJobMailbox implements IJobMailbox {
  /**
   * True once the connection is closed
   *
   * @var {boolean}
   */
  private closed = false;

  /**
   * @param {ImapFlow} client Connected client with the folder opened
   * @param {bigint} uidValidity `UIDVALIDITY` of the folder — a UID means the same e-mail only under it
   * @param {IIMAPJobMailboxOptions} options
   */
  constructor(
    private readonly client: ImapFlow,
    private readonly uidValidity: bigint,
    private readonly options: IIMAPJobMailboxOptions
  ) {}

  /**
   * Headers of the e-mails received since the given moment, newest first, at most `limit`
   *
   * @param {Date} since
   * @param {number} limit
   *
   * @returns {Promise<IJobMailHeaders[]>}
   */
  async listHeaders(since: Date, limit: number): Promise<IJobMailHeaders[]> {
    const uids = await this.client.search({ since: new Date(since.getTime() - DAY_MS) }, { uid: true });

    if (!uids || uids.length === 0) {
      return [];
    }

    const messages = await this.client.fetchAll(uids.join(','), { uid: true, envelope: true, internalDate: true }, { uid: true });

    return messages
      .map(message => this.toHeaders(message))
      .filter(headers => headers.receivedAt >= since)
      .sort((left, right) => right.receivedAt.getTime() - left.receivedAt.getTime())
      .slice(0, limit);
  }

  /**
   * Headers of the e-mail of the folder with this `Message-ID`; undefined when the folder has none — the server matches
   * a part of the header, code keeps only the whole of it
   *
   * @param {string} messageKey
   *
   * @returns {Promise<IJobMailHeaders | undefined>}
   */
  async findByKey(messageKey: string): Promise<IJobMailHeaders | undefined> {
    const uids = await this.client.search({ header: { [MESSAGE_ID_HEADER]: messageKey } }, { uid: true });

    if (!uids || uids.length === 0) {
      return undefined;
    }

    const messages = await this.client.fetchAll(uids.join(','), { uid: true, envelope: true, internalDate: true }, { uid: true });

    return messages.map(message => this.toHeaders(message)).find(headers => headers.messageKey === messageKey);
  }

  /**
   * One e-mail with its body
   *
   * @param {IJobMailHeaders} headers
   *
   * @throws {Error} `JOB_MAIL_MESSAGE_GONE` if the folder no longer has the e-mail
   *
   * @returns {Promise<IJobMailMessage>}
   */
  async fetchMessage(headers: IJobMailHeaders): Promise<IJobMailMessage> {
    const uid = headers.providerId.split(PROVIDER_ID_SEPARATOR).at(-1) ?? '';
    const message = await this.client.fetchOne(uid, { uid: true, source: true }, { uid: true });

    if (!message || !message.source) {
      throw new Error(`JOB_MAIL_MESSAGE_GONE: ${headers.providerId}`);
    }

    const parsed = await simpleParser(message.source, { skipImageLinks: true, skipTextToHtml: true });

    return { ...headers, html: parsed.html || null, text: parsed.text || null };
  }

  /**
   * Mark a handled e-mail as read and move it to the done folder; without a done folder, or on a server without `MOVE`,
   * it is only marked — never copied and deleted
   *
   * @param {IJobMailHeaders} headers
   *
   * @throws {Error} `JOB_MAIL_READ_ONLY` if the folder was opened read-only
   * @throws {Error} `JOB_MAIL_MESSAGE_GONE` if the e-mail is not of this folder under its current `UIDVALIDITY`
   * @throws {Error} `JOB_MAIL_ARCHIVE_FAILED` if the server refused the flag or the move
   *
   * @returns {Promise<JobMailArchiveEnum>}
   */
  async archive(headers: IJobMailHeaders): Promise<JobMailArchiveEnum> {
    if (!this.options.writable) {
      throw new Error('JOB_MAIL_READ_ONLY: the folder was opened for reading only');
    }

    const uid = this.uid(headers);

    try {
      await this.client.messageFlagsAdd(uid, [SEEN_FLAG], { uid: true });

      if (!this.options.doneMailbox || !this.client.capabilities.has(MOVE_CAPABILITY)) {
        return this.options.doneMailbox ? JobMailArchiveEnum.SEEN_NO_MOVE : JobMailArchiveEnum.SEEN;
      }

      const moved = await this.client.messageMove(uid, this.options.doneMailbox, { uid: true });

      if (!moved) {
        throw new Error('the server did not move it');
      }

      return JobMailArchiveEnum.MOVED;
    } catch (error) {
      throw new Error(`JOB_MAIL_ARCHIVE_FAILED: ${(error as Error).message}`, { cause: error });
    }
  }

  /**
   * Paths of every folder of the account, as the server names them
   *
   * @returns {Promise<string[]>}
   */
  async listFolders(): Promise<string[]> {
    return (await this.client.list()).map(folder => folder.path);
  }

  /**
   * Close the connection; safe to call twice
   *
   * @returns {Promise<void>}
   */
  async close(): Promise<void> {
    if (this.closed) {
      return;
    }

    this.closed = true;

    try {
      await this.client.logout();
    } catch {
      this.client.close();
    }
  }

  /**
   * UID of an e-mail this folder listed under its current `UIDVALIDITY`
   *
   * @param {IJobMailHeaders} headers
   *
   * @throws {Error} `JOB_MAIL_MESSAGE_GONE` if the id was issued under another `UIDVALIDITY`
   *
   * @returns {string}
   */
  private uid(headers: IJobMailHeaders): string {
    const [validity, uid] = headers.providerId.split(PROVIDER_ID_SEPARATOR);

    if (validity !== String(this.uidValidity) || !uid) {
      throw new Error(`JOB_MAIL_MESSAGE_GONE: ${headers.providerId}`);
    }

    return uid;
  }

  /**
   * Headers of a fetched e-mail
   *
   * @param {FetchMessageObject} message
   *
   * @returns {IJobMailHeaders}
   */
  private toHeaders(message: FetchMessageObject): IJobMailHeaders {
    const providerId = `${this.uidValidity}${PROVIDER_ID_SEPARATOR}${message.uid}`;
    const sender = message.envelope?.from?.[0];
    const received = message.internalDate ?? message.envelope?.date;

    return {
      providerId,
      messageKey: jobMailMessageKey(message.envelope?.messageId, JobMailProviderEnum.IMAP, providerId),
      senderName: sender?.name?.trim() || null,
      senderAddress: sender?.address?.trim().toLowerCase() ?? '',
      subject: message.envelope?.subject?.trim() ?? '',
      receivedAt: received ? new Date(received) : new Date(0)
    };
  }
}
