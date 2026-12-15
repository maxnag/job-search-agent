import { z } from 'zod';

import { sourceURLSchema } from '../../search/schemas/source-url.schema.js';

/**
 * Body of `POST /api/mail-replies/:id/bind`: the vacancy whose application the reply is about — by its id, or by its
 * link, an http(s) URL kept without its fragment as the links of a listing are. Exactly one of the two
 */
export const mailReplyBindBodySchema = z.union([
  z.strictObject({ vacancy_id: z.number().int().positive() }).transform(body => ({ vacancyId: body.vacancy_id })),
  z.strictObject({ url: sourceURLSchema }).transform(body => {
    const url = new URL(body.url);

    url.hash = '';

    return { url: url.href };
  })
]);

/**
 * Parsed body of `POST /api/mail-replies/:id/bind`
 */
export type MailReplyBindBodyType = z.output<typeof mailReplyBindBodySchema>;
