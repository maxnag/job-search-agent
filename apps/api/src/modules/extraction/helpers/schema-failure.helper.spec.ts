import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { schemaFailureFields } from './schema-failure.helper.js';

const SCHEMA = z.object({ title: z.string().min(1), country: z.string().length(2), skills: z.array(z.object({ name: z.string() })) });

describe('schemaFailureFields', () => {
  it('names the path and the code of every failed field, never its value', () => {
    const result = SCHEMA.safeParse({ title: '', country: 'Israel', skills: [{ name: 5 }] });
    const error = new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema', { cause: result.error });

    expect(schemaFailureFields(error)).toBe('title: too_small, country: too_big, skills.0.name: invalid_type');
  });

  it('names an answer that is not an object at all by the root', () => {
    const result = SCHEMA.safeParse('Backend Developer');
    const error = new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema', { cause: result.error });

    expect(schemaFailureFields(error)).toBe('(root): invalid_type');
  });

  it('tells an answer that is not JSON', () => {
    const error = new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer is not JSON', { cause: new SyntaxError('Unexpected token') });

    expect(schemaFailureFields(error)).toBe('not JSON');
  });

  it.each([
    ['another code', new Error('LLM_OUTPUT_TRUNCATED: extract answer reached max_tokens 4096')],
    ['the code only inside the message', new Error('Ollama busy, not LLM_OUTPUT_SCHEMA_INVALID: x')],
    ['a value that is not an error', 'LLM_OUTPUT_SCHEMA_INVALID: x']
  ])('gives nothing for %s', (_case, error) => {
    expect(schemaFailureFields(error)).toBeUndefined();
  });
});
