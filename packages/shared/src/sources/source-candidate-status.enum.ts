/**
 * State of a company board found by the discovery: `proposed` — it has positions some profile searches for and the
 * owner got a card; `added` — the owner made it a source; `ignored` — the owner declined it for good; `empty` — no
 * position passed the screening; `unread` — the board could not be read yet. The last two are checked again every day
 */
export enum SourceCandidateStatusEnum {
  PROPOSED = 'proposed',
  ADDED = 'added',
  IGNORED = 'ignored',
  EMPTY = 'empty',
  UNREAD = 'unread'
}
