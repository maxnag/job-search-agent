import { z } from 'zod';

import { ViewedKindEnum } from '@job-agent/shared';

/**
 * Longest key taken — a company key is a normalized name
 *
 * @type {number}
 */
const KEY_MAX_LENGTH = 500;

/**
 * Body of `POST /api/viewed`: the record the owner opened; every kind but a company is keyed by a number
 */
export const viewedBodySchema = z
  .object({ kind: z.enum(ViewedKindEnum), key: z.string().min(1).max(KEY_MAX_LENGTH) })
  .refine(body => body.kind === ViewedKindEnum.COMPANY || /^[1-9]\d*$/.test(body.key), { message: 'key is not an id', path: ['key'] });

/**
 * Parsed body of `POST /api/viewed`
 */
export type ViewedBodyType = z.output<typeof viewedBodySchema>;
