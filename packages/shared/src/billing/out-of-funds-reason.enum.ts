/**
 * Why a paid API refused a request for money
 */
export enum OutOfFundsReasonEnum {
  CREDIT = 'credit',
  PAYMENT = 'payment',
  TIER_SPEND_CAP = 'tier_spend_cap',
  SPEND_LIMIT = 'spend_limit',
  QUOTA = 'quota'
}
