import { connection } from 'next/server';
import { cache } from 'react';
import 'server-only';

import type { IApplyFormRequest, IPastedVacancyRequest, IVacancyActionRequest } from '@job-agent/shared';

import type { IVacancyAction } from '@/vacancies/vacancy-action.interface';

import { webEnv } from '../env';
import { type ApplyFormAnswerType, applyFormAnswerSchema } from '../schemas/apply-form-answer.schema';
import { type VacancyActionAnswerType, vacancyActionAnswerSchema } from '../schemas/vacancy-action-answer.schema';
import { type VacancyCardType, vacancyCardSchema } from '../schemas/vacancy-card.schema';
import { type VacancyFilterOptionsType, vacancyFilterOptionsSchema } from '../schemas/vacancy-filter-options.schema';
import { type VacancyListType, vacancyListSchema } from '../schemas/vacancy-list.schema';
import { requestJSON, requestOptional } from './request';

/**
 * The vacancies of the API — `/api/vacancies`
 */
export const vacanciesAPI = {
  /**
   * One page of the vacancies the query selects; the query carries the names of the API
   *
   * @param {URLSearchParams} query
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<VacancyListType>}
   */
  list: async (query: URLSearchParams): Promise<VacancyListType> => {
    await connection();

    const search = query.toString();

    return requestJSON(search ? `/api/vacancies?${search}` : '/api/vacancies', vacancyListSchema);
  },

  /**
   * The values the filters of the list of vacancies offer
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<VacancyFilterOptionsType>}
   */
  filterOptions: async (): Promise<VacancyFilterOptionsType> => {
    await connection();

    return requestJSON('/api/vacancies/filters', vacancyFilterOptionsSchema);
  },

  /**
   * A vacancy with everything known about it, read once per request of a page — its title and the page share it;
   * undefined when the API has no such vacancy
   *
   * @param {number} vacancyId
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<VacancyCardType | undefined>}
   */
  get: cache(async (vacancyId: number): Promise<VacancyCardType | undefined> => {
    await connection();

    return requestOptional(`/api/vacancies/${vacancyId}`, vacancyCardSchema);
  }),

  /**
   * Send a text the owner copied from the page of a vacancy — waits while the LLM reads it
   *
   * @param {IPastedVacancyRequest} body
   *
   * @throws {APIClientError} If the API refuses (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<VacancyCardType>}
   */
  addFromText: async (body: IPastedVacancyRequest): Promise<VacancyCardType> =>
    requestJSON('/api/vacancies/from-text', vacancyCardSchema, {
      method: 'POST',
      body,
      timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
    }),

  /**
   * Send the owner's choice about a vacancy to the API; `applied` may carry the channel and the profile of the
   * application
   *
   * @param {number} vacancyId
   * @param {IVacancyAction} action
   *
   * @throws {APIClientError} If the API fails, has no such vacancy or answers in an unknown shape
   *
   * @returns {Promise<VacancyActionAnswerType>}
   */
  recordAction: async (vacancyId: number, action: IVacancyAction): Promise<VacancyActionAnswerType> => {
    const body: IVacancyActionRequest = { kind: action.kind, channel: action.channel, profile_id: action.profileId };

    return requestJSON(`/api/vacancies/${vacancyId}/actions`, vacancyActionAnswerSchema, { method: 'POST', body });
  },

  /**
   * Ask the API to open the application form of a vacancy in the browser of its machine and fill it in from the current
   * resume of a profile — waits while the form loads
   *
   * @param {number} vacancyId
   * @param {number} profileId
   *
   * @throws {APIClientError} If the API refuses (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<ApplyFormAnswerType>}
   */
  fillApplyForm: async (vacancyId: number, profileId: number): Promise<ApplyFormAnswerType> => {
    const body: IApplyFormRequest = { profile_id: profileId };

    return requestJSON(`/api/vacancies/${vacancyId}/apply-form`, applyFormAnswerSchema, {
      method: 'POST',
      body,
      timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
    });
  }
};
