import { z } from 'zod';

/**
 * Longest link a source may have
 *
 * @type {number}
 */
const URL_MAX_LENGTH = 2000;

/**
 * Link to a career page the owner gives
 */
export const sourceURLSchema = z
  .string()
  .trim()
  .max(URL_MAX_LENGTH)
  .pipe(z.url({ protocol: /^https?$/ }));
