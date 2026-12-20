---
paths:
  - "**/llm/**"
  - "**/agents/**"
  - "**/prompts/**"
---

# LLM Calls — what this project adds

## The port

- [ ] The port is `LLMClient` (`apps/api/src/modules/llm`); the provider is `LLM_PROVIDER`; an adapter extends
      `LLMClient` and is bound in `LLMModule`
- [ ] The model and its parameters come from `llm_settings` (provider + step) through `LLMSettingsService`; a new
      step is a `LLMStepEnum` value plus a seed row
- [ ] Provider parameters are validated by the provider's Zod schema (`schemas/*-params.schema.ts`); Anthropic has no
      temperature — thinking and effort only
- [ ] The timeout is `LLM_TIMEOUT_MS`, the token limit is the step's `max_tokens`; a cut answer is `LLM_OUTPUT_TRUNCATED`

## Tokens and prices (ADR-041)

- [ ] An adapter runs every request through `LLMCallRecorderService.measure` and reports the tokens as soon as the answer
      comes, before it checks it: a cut or invalid answer is paid for too. `inputTokens` leaves out the tokens of the
      cache — a provider that counts them in has them subtracted by its adapter
- [ ] A price is a row of `llm_prices`, never a number in code; a price with tiers has a row per tier, `*` stands for any
      model of a provider. A new default model in the seed of `llm_settings` comes with its price in the seed
- [ ] `llm_calls` never holds the text of a request or an answer

## Structured output

- [ ] One Zod schema per answer: Anthropic `output_config.format`, Ollama `format`; a mismatch is
      `LLM_OUTPUT_SCHEMA_INVALID`, a permanent job failure after the repair attempt
- [ ] The LLM extracts and classifies; it never scores a vacancy or decides whether it fits (ADR-002)

## Text from the web (ADR-020)

- [ ] A step that reads a page or an e-mail gets that text through `fenceUntrusted(tag, text)`
      (`llm/helpers/untrusted-text.helper.ts`)

## Health

- [ ] Anthropic is checked by `models.retrieve`, Ollama by `GET /api/tags`; an unreachable LLM never stops the
      application from starting — `/health` reports it
