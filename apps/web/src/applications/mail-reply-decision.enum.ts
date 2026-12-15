/**
 * What the owner decides about a reply: tie it to the application of a vacancy — given by its ID or by its link —, set
 * it aside, or untie it
 */
export enum MailReplyDecisionEnum {
  BIND = 'bind',
  DISMISS = 'dismiss',
  UNBIND = 'unbind'
}
