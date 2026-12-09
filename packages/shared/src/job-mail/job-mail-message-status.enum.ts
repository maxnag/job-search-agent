/**
 * What became of an e-mail read from the mailbox: `processed` — a job alert whose links were read, or a reply written
 * into its application; `ignored` — not a job alert, or the alert of a source the owner switched off, its body never
 * fetched; `failed` — a job alert or a reply that failed after its last attempt; `unmatched` — a reply code tied to no
 * single application: it stays in the inbox until the owner ties it in the web; `dismissed` — a reply about no
 * application: about a new position, one that names neither a company nor a position, or one the owner set aside.
 * None of them is read again
 */
export enum JobMailMessageStatusEnum {
  PROCESSED = 'processed',
  IGNORED = 'ignored',
  FAILED = 'failed',
  UNMATCHED = 'unmatched',
  DISMISSED = 'dismissed'
}
