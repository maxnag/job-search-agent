import { z } from 'zod';

import { type IPastedVacancyRequest, PASTED_TEXT_MAX_CHARS, PASTED_TITLE_MAX_CHARS, PASTED_URL_MAX_CHARS } from '@job-agent/shared';

/**
 * Body the browser extension sends to `POST /api/pasted-vacancies`
 */
export const pastedVacancyRequestSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(PASTED_URL_MAX_CHARS),
  page_title: z.string().max(PASTED_TITLE_MAX_CHARS),
  text: z.string().max(PASTED_TEXT_MAX_CHARS)
}) satisfies z.ZodType<IPastedVacancyRequest>;
