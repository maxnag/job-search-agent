import { connection } from 'next/server';
import { cache } from 'react';
import 'server-only';

import type { IMailReplyBindRequest, IMailReplyBindURLRequest } from '@job-agent/shared';

import { type MailReplyCountType, mailReplyCountSchema } from '../schemas/mail-reply-count.schema';
import { type MailReplyListType, mailReplyListSchema } from '../schemas/mail-reply-list.schema';
import { requestJSON } from './request';

/**
 * The replies about applications tied to no single application — `/api/mail-replies`
 */
export const mailRepliesAPI = {
  /**
   * The replies tied to no single application, the latest first
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<MailReplyListType>}
   */
  list: async (): Promise<MailReplyListType> => {
    await connection();

    return requestJSON('/api/mail-replies', mailReplyListSchema);
  },

  /**
   * Number of the replies tied to no single application, read once per request of a page — the menu badge and the
   * page share it
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<MailReplyCountType>}
   */
  count: cache(async (): Promise<MailReplyCountType> => {
    await connection();

    return requestJSON('/api/mail-replies/count', mailReplyCountSchema);
  }),

  /**
   * Tie a reply to the application of a vacancy, by its id or by its link — the API finds or adds the vacancy of a
   * link and opens its application
   *
   * @param {number} jobMailMessageId
   * @param {IMailReplyBindRequest | IMailReplyBindURLRequest} request
   *
   * @throws {APIClientError} If the API refuses (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<MailReplyCountType>} The replies left
   */
  bind: async (jobMailMessageId: number, request: IMailReplyBindRequest | IMailReplyBindURLRequest): Promise<MailReplyCountType> =>
    requestJSON(`/api/mail-replies/${jobMailMessageId}/bind`, mailReplyCountSchema, { method: 'POST', body: request }),

  /**
   * Set a reply aside as about no application
   *
   * @param {number} jobMailMessageId
   *
   * @throws {APIClientError} If the API refuses (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<MailReplyCountType>} The replies left
   */
  dismiss: async (jobMailMessageId: number): Promise<MailReplyCountType> =>
    requestJSON(`/api/mail-replies/${jobMailMessageId}/dismiss`, mailReplyCountSchema, { method: 'POST' }),

  /**
   * Untie a reply from its application
   *
   * @param {number} jobMailMessageId
   *
   * @throws {APIClientError} If the API refuses (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<MailReplyCountType>} The replies left
   */
  unbind: async (jobMailMessageId: number): Promise<MailReplyCountType> =>
    requestJSON(`/api/mail-replies/${jobMailMessageId}/unbind`, mailReplyCountSchema, { method: 'POST' })
};
