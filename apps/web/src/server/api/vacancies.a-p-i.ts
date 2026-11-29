import { connection } from 'next/server';
import 'server-only';

import type { IApplyFormRequest, IVacancyActionRequest } from '@job-agent/shared';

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
   * A vacancy with everything known about it; undefined when the API has no such vacancy
   *
   * @param {number} vacancyId
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<VacancyCardType | undefined>}
   */
  get: async (vacancyId: number): Promise<VacancyCardType | undefined> => {
    await connection();

    return requestOptional(`/api/vacancies/${vacancyId}`, vacancyCardSchema);
  },

  /**
   * Send the owner's choice about a vacancy to the API; `applied` may carry the channel and the profile of the
   * application
   *
   * @param {number} vacancyId
   * @param {IVacancyActionRequest} request
   *
   * @throws {APIClientError} If the API fails, has no such vacancy or answers in an unknown shape
   *
   * @returns {Promise<VacancyActionAnswerType>}
   */
  recordAction: async (vacancyId: number, request: IVacancyActionRequest): Promise<VacancyActionAnswerType> =>
    requestJSON(`/api/vacancies/${vacancyId}/actions`, vacancyActionAnswerSchema, { method: 'POST', body: request }),

  /**
   * Ask the API to open the application form of a vacancy in the browser of its machine and fill it in from the current
   * resume of a profile — waits while the form loads
   *
   * @param {number} vacancyId
   * @param {IApplyFormRequest} request
   *
   * @throws {APIClientError} If the API refuses (`apiCode` says why), fails or answers in an unknown shape
   *
   * @returns {Promise<ApplyFormAnswerType>}
   */
  fillApplyForm: async (vacancyId: number, request: IApplyFormRequest): Promise<ApplyFormAnswerType> =>
    requestJSON(`/api/vacancies/${vacancyId}/apply-form`, applyFormAnswerSchema, {
      method: 'POST',
      body: request,
      timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
    })
};
