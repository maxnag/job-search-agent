import { connection } from 'next/server';
import 'server-only';

import type { SourceCandidateDecisionEnum } from '@job-agent/shared';

import { webEnv } from '../env';
import { type SourceAddAnswerType, sourceAddAnswerSchema } from '../schemas/source-add-answer.schema';
import {
  type SourceCandidateDecisionAnswerType,
  sourceCandidateDecisionAnswerSchema
} from '../schemas/source-candidate-decision-answer.schema';
import { type SourceCandidateListType, sourceCandidateListSchema } from '../schemas/source-candidate-list.schema';
import { type SourceListType, sourceListSchema } from '../schemas/source-list.schema';
import { type SourceUpdateAnswerType, sourceUpdateAnswerSchema } from '../schemas/source-update-answer.schema';
import { requestJSON } from './request';

/**
 * The sources and the discovery candidates of the API — `/api/sources`
 */
export const sourcesAPI = {
  /**
   * Every source the query selects
   *
   * @param {URLSearchParams} query
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<SourceListType>}
   */
  list: async (query: URLSearchParams): Promise<SourceListType> => {
    await connection();

    const search = query.toString();

    return requestJSON(search ? `/api/sources?${search}` : '/api/sources', sourceListSchema);
  },

  /**
   * Add a career page by its link; a board is read once, so the request may take seconds
   *
   * @param {string} url
   * @param {string} [name]
   *
   * @throws {APIClientError} If the API refuses the link (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<SourceAddAnswerType>}
   */
  add: async (url: string, name?: string): Promise<SourceAddAnswerType> =>
    requestJSON('/api/sources', sourceAddAnswerSchema, {
      method: 'POST',
      body: { url, name },
      timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
    }),

  /**
   * Switch a source on or off
   *
   * @param {number} sourceId
   * @param {boolean} isActive
   *
   * @throws {APIClientError} If the API fails, has no such source or answers in an unknown shape
   *
   * @returns {Promise<SourceUpdateAnswerType>}
   */
  setActive: async (sourceId: number, isActive: boolean): Promise<SourceUpdateAnswerType> =>
    requestJSON(`/api/sources/${sourceId}`, sourceUpdateAnswerSchema, { method: 'PATCH', body: { is_active: isActive } }),

  /**
   * The company boards the discovery found
   *
   * @param {URLSearchParams} query
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<SourceCandidateListType>}
   */
  candidates: async (query: URLSearchParams): Promise<SourceCandidateListType> => {
    await connection();

    const search = query.toString();

    return requestJSON(search ? `/api/sources/candidates?${search}` : '/api/sources/candidates', sourceCandidateListSchema);
  },

  /**
   * Decide about a discovery candidate — add its board as a source, which reads it and queues its scan, or ignore it
   *
   * @param {number} sourceCandidateId
   * @param {SourceCandidateDecisionEnum} decision
   *
   * @throws {APIClientError} If the API fails, has no such candidate or answers in an unknown shape
   *
   * @returns {Promise<SourceCandidateDecisionAnswerType>}
   */
  decideCandidate: async (sourceCandidateId: number, decision: SourceCandidateDecisionEnum): Promise<SourceCandidateDecisionAnswerType> =>
    requestJSON(`/api/sources/candidates/${sourceCandidateId}/decision`, sourceCandidateDecisionAnswerSchema, {
      method: 'POST',
      body: { decision },
      timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
    })
};
