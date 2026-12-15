/**
 * The nodes of the funnel of the home page — the way of the vacancies found in the period in the owner's countries:
 * screened out by code, no verdict yet, not fitting, fitting or almost fitting; then the owner's choice — or the
 * vacancy closed before it — and the application with its answers — an automatic receipt of the CV is not one
 */
export enum DashboardFunnelNodeEnum {
  FOUND = 'found',
  SCREENED_OUT = 'screened_out',
  NO_VERDICT = 'no_verdict',
  NO_FIT = 'no_fit',
  MATCHED = 'matched',
  INTERESTED = 'interested',
  SKIPPED = 'skipped',
  NO_CHOICE = 'no_choice',
  CLOSED = 'closed',
  APPLIED = 'applied',
  NO_ANSWER = 'no_answer',
  AUTO_REPLY = 'auto_reply',
  ANSWERED = 'answered',
  INTERVIEW = 'interview',
  OFFER = 'offer',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn',
  WAITING = 'waiting'
}
