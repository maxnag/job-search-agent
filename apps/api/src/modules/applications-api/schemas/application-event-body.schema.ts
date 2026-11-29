import { z } from 'zod';

import { ApplicationStatusEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';

/**
 * Longest note of a status
 *
 * @type {number}
 */
const NOTE_MAX_LENGTH = 2000;

/**
 * Body of `POST /api/applications/:id/events`: the status, its day — a real date, not after today on the owner's
 * machine — and a note
 */
export const applicationEventBodySchema = z.object({
  status: z.enum(ApplicationStatusEnum),
  at: z.iso.date().refine(day => day <= localDay(), { message: 'the day is in the future' }),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX_LENGTH)
    .optional()
    .transform(note => note || undefined)
});

/**
 * Parsed body of `POST /api/applications/:id/events`
 */
export type ApplicationEventBodyType = z.output<typeof applicationEventBodySchema>;
