/**
 * Where an application stands: sent, answered, an interview, then an offer, a refusal or withdrawn by the owner. The
 * owner sets any of them in any order; the latest by its date is the current one
 */
export enum ApplicationStatusEnum {
  APPLIED = 'applied',
  RESPONDED = 'responded',
  INTERVIEW = 'interview',
  OFFER = 'offer',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn'
}
