import { z } from 'zod';

/**
 * Body of `POST /api/mail-replies/:id/bind`: the vacancy whose application the reply is about
 */
export const mailReplyBindBodySchema = z
  .object({ vacancy_id: z.number().int().positive() })
  .transform(body => ({ vacancyId: body.vacancy_id }));

/**
 * Parsed body of `POST /api/mail-replies/:id/bind`
 */
export type MailReplyBindBodyType = z.output<typeof mailReplyBindBodySchema>;
