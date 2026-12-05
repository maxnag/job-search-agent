/**
 * How an IMAP folder was opened
 */
export interface IIMAPJobMailboxOptions {
  /**
   * True when the folder was opened by `SELECT` — the handled e-mails may be marked and moved
   *
   * @var {boolean}
   */
  readonly writable: boolean;

  /**
   * Folder the handled e-mails move to, null to leave them in place
   *
   * @var {string | null}
   */
  readonly doneMailbox: string | null;
}
