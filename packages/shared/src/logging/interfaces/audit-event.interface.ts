import type { AuditOutcomeEnum } from '../audit-outcome.enum.js';

/**
 * An audited action: a sign-up, a sign-in, a failed sign-in, a change of rights, a refused access, a purchase
 */
export interface IAuditEvent {
  /**
   * What happened, as a dotted name: `user.signed_in`, `order.paid`
   *
   * @var {string}
   */
  readonly event: string;

  /**
   * How it ended
   *
   * @var {AuditOutcomeEnum}
   */
  readonly outcome: AuditOutcomeEnum;

  /**
   * Pseudonymous id of the person who acted, when known; never the e-mail
   *
   * @var {string}
   */
  readonly userId?: string;

  /**
   * Kind of the entity acted on: `order`, `role`
   *
   * @var {string}
   */
  readonly targetType?: string;

  /**
   * Id of the entity acted on
   *
   * @var {string}
   */
  readonly targetId?: string;

  /**
   * IP address of the client: allowed on an audit line only
   *
   * @var {string}
   */
  readonly clientIP?: string;

  /**
   * Technical and pseudonymous details of the event: an amount, a plan, a role; never personal data
   *
   * @var {Readonly<Record<string, string | number | boolean>>}
   */
  readonly details?: Readonly<Record<string, string | number | boolean>>;

  /**
   * The message of the line, when the name of the event is not enough
   *
   * @var {string}
   */
  readonly message?: string;
}
