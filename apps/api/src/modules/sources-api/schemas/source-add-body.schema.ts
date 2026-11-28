import { z } from 'zod';

/**
 * Longest link a source may have
 *
 * @type {number}
 */
const URL_MAX_LENGTH = 2000;

/**
 * Longest company name the owner may give
 *
 * @type {number}
 */
const NAME_MAX_LENGTH = 200;

/**
 * Body of `POST /api/sources`: a link to a career page and, if wanted, the name of the company
 */
export const sourceAddBodySchema = z.object({
  url: z
    .string()
    .trim()
    .max(URL_MAX_LENGTH)
    .pipe(z.url({ protocol: /^https?$/ })),
  name: z
    .string()
    .trim()
    .max(NAME_MAX_LENGTH)
    .transform(value => value || undefined)
    .optional()
});

/**
 * Parsed body of `POST /api/sources`
 */
export type SourceAddBodyType = z.output<typeof sourceAddBodySchema>;
