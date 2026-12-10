/**
 * How an audited action ended: `outcome` of an audit line
 */
export enum AuditOutcomeEnum {
  /** The action was done */
  SUCCESS = 'success',

  /** The action was tried and failed: a wrong password, a declined payment */
  FAILURE = 'failure',

  /** The system refused the action: no rights, a rate limit, a locked account; written as `warn` */
  BLOCKED = 'blocked'
}
