/**
 * What a decision of the owner about a reply did: `done`; `not_found` — no such reply; `decided` — the reply is not
 * waiting for a decision, or is not tied; `not_applied` — the vacancy has no application to tie it to
 */
export enum MailReplyDecisionResultEnum {
  DONE = 'done',
  NOT_FOUND = 'not_found',
  DECIDED = 'decided',
  NOT_APPLIED = 'not_applied'
}
