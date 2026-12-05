import { ZodError } from 'zod';

/**
 * Code of an LLM answer that is not JSON or does not match the schema
 *
 * @type {string}
 */
const SCHEMA_INVALID_CODE = 'LLM_OUTPUT_SCHEMA_INVALID';

/**
 * What an answer that is not JSON is told by
 *
 * @type {string}
 */
const NOT_JSON = 'not JSON';

/**
 * Path of an issue about the answer as a whole
 *
 * @type {string}
 */
const ROOT_PATH = '(root)';

/**
 * The fields an LLM answer failed its schema on — `title: too_small, country: invalid_value` — paths and codes only,
 * never the values, which are text of the site; `not JSON` for an answer that is not JSON; `undefined` for any other
 * error
 *
 * @param {unknown} error
 *
 * @returns {string | undefined}
 */
export function schemaFailureFields(error: unknown): string | undefined {
  if (!(error instanceof Error) || !error.message.startsWith(`${SCHEMA_INVALID_CODE}:`)) {
    return undefined;
  }

  if (!(error.cause instanceof ZodError)) {
    return NOT_JSON;
  }

  return error.cause.issues.map(issue => `${issue.path.map(String).join('.') || ROOT_PATH}: ${issue.code}`).join(', ');
}
