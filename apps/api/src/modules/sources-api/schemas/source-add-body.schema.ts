import { z } from 'zod';

import { sourceNameSchema } from '../../search/schemas/source-name.schema.js';
import { sourceURLSchema } from '../../search/schemas/source-url.schema.js';

/**
 * Body of `POST /api/sources`: a link to a career page and, if wanted, the name of the company
 */
export const sourceAddBodySchema = z.object({
  url: sourceURLSchema,
  name: sourceNameSchema
});

/**
 * Parsed body of `POST /api/sources`
 */
export type SourceAddBodyType = z.output<typeof sourceAddBodySchema>;
