/**
 * How a call of the LLM ended: `truncated` — the answer was cut by the token limit, `schema_invalid` — it does not match
 * the schema; both are paid for. `failed` — no answer came: a timeout, a refusal of the provider
 */
export enum LLMCallOutcomeEnum {
  OK = 'ok',
  TRUNCATED = 'truncated',
  SCHEMA_INVALID = 'schema_invalid',
  FAILED = 'failed'
}
