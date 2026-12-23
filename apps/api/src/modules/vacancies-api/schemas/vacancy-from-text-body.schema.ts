import { z } from 'zod';

import { PASTED_TEXT_MAX_CHARS, PASTED_TITLE_MAX_CHARS, PASTED_URL_MAX_CHARS } from '@job-agent/shared';

/**
 * Body of `POST /api/vacancies/from-text`: the text the owner copied, with the address and the title of its tab
 */
export const vacancyFromTextBodySchema = z
  .object({
    url: z.url({ protocol: /^https?$/ }).max(PASTED_URL_MAX_CHARS),
    page_title: z.string().max(PASTED_TITLE_MAX_CHARS),
    text: z.string().max(PASTED_TEXT_MAX_CHARS)
  })
  .transform(({ page_title, ...body }) => ({ ...body, pageTitle: page_title }));

/**
 * Parsed body of `POST /api/vacancies/from-text`
 */
export type VacancyFromTextBodyType = z.output<typeof vacancyFromTextBodySchema>;
