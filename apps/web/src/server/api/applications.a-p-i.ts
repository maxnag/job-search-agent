import { connection } from 'next/server';
import { cache } from 'react';
import 'server-only';

import type { ApplicationChannelEnum, IApplicationEventRequest } from '@job-agent/shared';

import { type ApplicationCardType, applicationCardSchema } from '../schemas/application-card.schema';
import { type ApplicationListType, applicationListSchema } from '../schemas/application-list.schema';
import { requestJSON, requestOptional } from './request';

/**
 * The applications of the API — `/api/applications`
 */
export const applicationsAPI = {
  /**
   * One page of the applications the query selects; the query carries the names of the API
   *
   * @param {URLSearchParams} query
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<ApplicationListType>}
   */
  list: async (query: URLSearchParams): Promise<ApplicationListType> => {
    await connection();

    const search = query.toString();

    return requestJSON(search ? `/api/applications?${search}` : '/api/applications', applicationListSchema);
  },

  /**
   * An application with its history, read once per request of a page — its title and the page share it; undefined
   * when the API has no such application
   *
   * @param {number} applicationId
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<ApplicationCardType | undefined>}
   */
  get: cache(async (applicationId: number): Promise<ApplicationCardType | undefined> => {
    await connection();

    return requestOptional(`/api/applications/${applicationId}`, applicationCardSchema);
  }),

  /**
   * Add a status to the history of an application
   *
   * @param {number} applicationId
   * @param {IApplicationEventRequest} event
   *
   * @throws {APIClientError} If the API fails, has no such application or answers in an unknown shape
   *
   * @returns {Promise<ApplicationCardType>}
   */
  addEvent: async (applicationId: number, event: IApplicationEventRequest): Promise<ApplicationCardType> =>
    requestJSON(`/api/applications/${applicationId}/events`, applicationCardSchema, { method: 'POST', body: event }),

  /**
   * Set how an application was sent
   *
   * @param {number} applicationId
   * @param {ApplicationChannelEnum} channel
   *
   * @throws {APIClientError} If the API fails, has no such application or answers in an unknown shape
   *
   * @returns {Promise<ApplicationCardType>}
   */
  setChannel: async (applicationId: number, channel: ApplicationChannelEnum): Promise<ApplicationCardType> =>
    requestJSON(`/api/applications/${applicationId}`, applicationCardSchema, { method: 'PATCH', body: { channel } })
};
