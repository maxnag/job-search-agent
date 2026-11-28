import { z } from 'zod';

import { SourceAddErrorEnum } from './source-add-error.enum';

/**
 * Longest link a source may have
 *
 * @type {number}
 */
const URL_MAX_LENGTH = 2000;

/**
 * Longest company name
 *
 * @type {number}
 */
export const SOURCE_NAME_MAX_LENGTH = 200;

/**
 * Every reason the check can give
 *
 * @type {ReadonlySet<string>}
 */
const ERROR_CODES: ReadonlySet<string> = new Set(Object.values(SourceAddErrorEnum));

/**
 * The form *Add a source*: a link to a career page and, if given, the name of the company
 */
const sourceFormSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, SourceAddErrorEnum.URL_REQUIRED)
    .max(URL_MAX_LENGTH, SourceAddErrorEnum.URL_INVALID)
    .pipe(z.url({ protocol: /^https?$/, error: SourceAddErrorEnum.URL_INVALID })),
  name: z
    .string()
    .trim()
    .max(SOURCE_NAME_MAX_LENGTH, SourceAddErrorEnum.NAME_TOO_LONG)
    .transform(value => value || undefined)
    .optional()
});

/**
 * The checked form, or the first reason it is wrong. The same check runs in the browser before sending and in the
 * Server Action before the API is called
 *
 * @param {unknown} url
 * @param {unknown} name
 *
 * @returns {{ url: string, name?: string } | SourceAddErrorEnum}
 */
export function validateSourceForm(url: unknown, name: unknown): { url: string; name?: string } | SourceAddErrorEnum {
  const parsed = sourceFormSchema.safeParse({ url: typeof url === 'string' ? url : '', name: typeof name === 'string' ? name : undefined });

  if (parsed.success) {
    return parsed.data;
  }

  const message = parsed.error.issues[0]?.message;

  return message !== undefined && ERROR_CODES.has(message) ? (message as SourceAddErrorEnum) : SourceAddErrorEnum.URL_INVALID;
}
