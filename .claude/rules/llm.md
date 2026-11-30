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
- [ ] Never log a prompt or an answer that carries an e-mail body
