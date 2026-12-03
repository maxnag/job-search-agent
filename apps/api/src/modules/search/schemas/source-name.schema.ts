import { z } from 'zod';

/**
 * Longest company name the owner may give
 *
 * @type {number}
 */
const NAME_MAX_LENGTH = 200;

/**
 * Company name the owner gives with a link; an empty one is none
 */
export const sourceNameSchema = z
  .string()
  .trim()
  .max(NAME_MAX_LENGTH)
  .transform(value => value || undefined)
  .optional();
