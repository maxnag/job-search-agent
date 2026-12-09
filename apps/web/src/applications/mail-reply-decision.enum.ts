/**
 * What the owner decides about a reply: tie it to the application of a vacancy, set it aside, or untie it
 */
export enum MailReplyDecisionEnum {
  BIND = 'bind',
  DISMISS = 'dismiss',
  UNBIND = 'unbind'
}
