import { connection } from 'next/server';
import 'server-only';
import { z } from 'zod';

import type {
  ApplicationChannelEnum,
  IApplicationEventRequest,
  IVacancyActionRequest,
  SourceCandidateDecisionEnum
} from '@job-agent/shared';

import { APIClientError } from './a-p-i-client.error';
import { APIErrorCodeEnum } from './a-p-i-error-code.enum';
import { APIHealthStatusEnum } from './a-p-i-health-status.enum';
import { webEnv } from './env';
import { type ApplicationCardType, applicationCardSchema } from './schemas/application-card.schema';
import { type ApplicationListType, applicationListSchema } from './schemas/application-list.schema';
import { type CompanyListType, companyListSchema } from './schemas/company-list.schema';
import { type CompanyType, companySchema } from './schemas/company.schema';
import { type ResumeProfilesType, resumeProfilesSchema } from './schemas/resume-profiles.schema';
import { type ResumeUploadAnswerType, resumeUploadAnswerSchema } from './schemas/resume-upload-answer.schema';
import { type ResumeVersionListType, resumeVersionListSchema } from './schemas/resume-version-list.schema';
import { type SourceAddAnswerType, sourceAddAnswerSchema } from './schemas/source-add-answer.schema';
import {
  type SourceCandidateDecisionAnswerType,
  sourceCandidateDecisionAnswerSchema
} from './schemas/source-candidate-decision-answer.schema';
import { type SourceCandidateListType, sourceCandidateListSchema } from './schemas/source-candidate-list.schema';
import { type SourceListType, sourceListSchema } from './schemas/source-list.schema';
import { type VacancyActionAnswerType, vacancyActionAnswerSchema } from './schemas/vacancy-action-answer.schema';
import { type VacancyCardType, vacancyCardSchema } from './schemas/vacancy-card.schema';
import { type VacancyFilterOptionsType, vacancyFilterOptionsSchema } from './schemas/vacancy-filter-options.schema';
import { type VacancyListType, vacancyListSchema } from './schemas/vacancy-list.schema';

/**
 * Status code of an answer the API gives when it runs but a dependency (database, Redis, LLM) does not
 *
 * @type {number}
 */
const SERVICE_UNAVAILABLE = 503;

/**
 * The part of the `/health` answer the header needs
 */
const healthSchema = z.object({
  status: z.enum(['ok', 'error'])
});

/**
 * Status code of an answer the API gives for a record it does not have
 *
 * @type {number}
 */
const NOT_FOUND = 404;

/**
 * How to send a request to the API
 */
interface IRequestOptions {
  /**
   * HTTP method; GET unless given
   *
   * @var {'GET' | 'POST' | 'PATCH'}
   */
  readonly method?: 'GET' | 'POST' | 'PATCH';

  /**
   * Body, sent as JSON — or as `multipart/form-data` when it is a form
   *
   * @var {unknown}
   */
  readonly body?: unknown;

  /**
   * Limit of the request in milliseconds; `WEB_API_TIMEOUT_MS` unless given
   *
   * @var {number}
   */
  readonly timeoutMs?: number;

  /**
   * Statuses besides 2xx whose body is still an answer
   *
   * @var {readonly number[]}
   */
  readonly acceptedStatuses?: readonly number[];
}

/**
 * The code of an error answer of the API — `{ code, message }` — if it has one
 */
const errorAnswerSchema = z.object({ code: z.string() });

/**
 * The body of a request as `fetch` sends it: a form as it is, anything else as JSON
 *
 * @param {unknown} body
 *
 * @returns {RequestInit}
 */
function bodyOf(body: unknown): RequestInit {
  if (body === undefined) {
    return {};
  }

  if (body instanceof FormData) {
    return { body };
  }

  return { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

/**
 * Send a request to the API and parse its JSON answer by the schema. Every answer is fresh — nothing is cached
 *
 * @param {string} path
 * @param {z.ZodType<TAnswer>} schema
 * @param {IRequestOptions} [options]
 *
 * @template TAnswer
 *
 * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT`, `API_NOT_FOUND`, `API_ERROR` or `API_INVALID_ANSWER`
 *
 * @returns {Promise<TAnswer>}
 */
async function requestJSON<TAnswer>(path: string, schema: z.ZodType<TAnswer>, options: IRequestOptions = {}): Promise<TAnswer> {
  const { method = 'GET', body, acceptedStatuses = [], timeoutMs = webEnv.WEB_API_TIMEOUT_MS } = options;
  let response: Response;

  try {
    response = await fetch(new URL(path, webEnv.WEB_API_URL), {
      method,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
      ...bodyOf(body)
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new APIClientError(APIErrorCodeEnum.API_TIMEOUT, `The API did not answer ${path} in time`, error);
    }

    throw new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, `The API is not reachable for ${path}`, error);
  }

  if (response.status === NOT_FOUND && !acceptedStatuses.includes(NOT_FOUND)) {
    throw new APIClientError(APIErrorCodeEnum.API_NOT_FOUND, `The API has nothing at ${path}`);
  }

  if (!response.ok && !acceptedStatuses.includes(response.status)) {
    const answer = errorAnswerSchema.safeParse(await response.json().catch(() => undefined));

    throw new APIClientError(
      APIErrorCodeEnum.API_ERROR,
      `The API answered ${path} with ${response.status}`,
      undefined,
      answer.success ? answer.data.code : undefined
    );
  }

  const parsed = schema.safeParse(await response.json().catch(() => undefined));

  if (!parsed.success) {
    throw new APIClientError(APIErrorCodeEnum.API_INVALID_ANSWER, `The API answered ${path} in an unknown shape`, parsed.error);
  }

  return parsed.data;
}

/**
 * State of the API: running, running without a dependency, or not reachable at all. It is read on every request —
 * `connection()` tells Next the component is dynamic before the request is sent, so the catch below never hides that
 * signal from the build
 *
 * @returns {Promise<APIHealthStatusEnum>}
 */
export async function getAPIHealth(): Promise<APIHealthStatusEnum> {
  await connection();

  try {
    const health = await requestJSON('/health', healthSchema, { acceptedStatuses: [SERVICE_UNAVAILABLE] });

    return health.status === 'ok' ? APIHealthStatusEnum.OK : APIHealthStatusEnum.DEGRADED;
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'API health check failed', code: error.code });

      return APIHealthStatusEnum.DOWN;
    }

    throw error;
  }
}

/**
 * One page of the vacancies the query selects; the query carries the names of the API
 *
 * @param {URLSearchParams} query
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<VacancyListType>}
 */
export async function getVacancies(query: URLSearchParams): Promise<VacancyListType> {
  await connection();

  const search = query.toString();

  return requestJSON(search ? `/api/vacancies?${search}` : '/api/vacancies', vacancyListSchema);
}

/**
 * The values the filters of the list of vacancies offer
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<VacancyFilterOptionsType>}
 */
export async function getVacancyFilterOptions(): Promise<VacancyFilterOptionsType> {
  await connection();

  return requestJSON('/api/vacancies/filters', vacancyFilterOptionsSchema);
}

/**
 * A vacancy with everything known about it; undefined when the API has no such vacancy
 *
 * @param {number} vacancyId
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<VacancyCardType | undefined>}
 */
export async function getVacancy(vacancyId: number): Promise<VacancyCardType | undefined> {
  await connection();

  try {
    return await requestJSON(`/api/vacancies/${vacancyId}`, vacancyCardSchema);
  } catch (error) {
    if (error instanceof APIClientError && error.code === APIErrorCodeEnum.API_NOT_FOUND) {
      return undefined;
    }

    throw error;
  }
}

/**
 * Send the owner's choice about a vacancy to the API; `applied` may carry the channel and the profile of the application
 *
 * @param {number} vacancyId
 * @param {IVacancyActionRequest} request
 *
 * @throws {APIClientError} If the API fails, has no such vacancy or answers in an unknown shape
 *
 * @returns {Promise<VacancyActionAnswerType>}
 */
export async function recordVacancyAction(vacancyId: number, request: IVacancyActionRequest): Promise<VacancyActionAnswerType> {
  return requestJSON(`/api/vacancies/${vacancyId}/actions`, vacancyActionAnswerSchema, { method: 'POST', body: request });
}

/**
 * One page of the applications the query selects; the query carries the names of the API
 *
 * @param {URLSearchParams} query
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<ApplicationListType>}
 */
export async function getApplications(query: URLSearchParams): Promise<ApplicationListType> {
  await connection();

  const search = query.toString();

  return requestJSON(search ? `/api/applications?${search}` : '/api/applications', applicationListSchema);
}

/**
 * An application with its history; undefined when the API has no such application
 *
 * @param {number} applicationId
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<ApplicationCardType | undefined>}
 */
export async function getApplication(applicationId: number): Promise<ApplicationCardType | undefined> {
  await connection();

  try {
    return await requestJSON(`/api/applications/${applicationId}`, applicationCardSchema);
  } catch (error) {
    if (error instanceof APIClientError && error.code === APIErrorCodeEnum.API_NOT_FOUND) {
      return undefined;
    }

    throw error;
  }
}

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
export async function addApplicationEvent(applicationId: number, event: IApplicationEventRequest): Promise<ApplicationCardType> {
  return requestJSON(`/api/applications/${applicationId}/events`, applicationCardSchema, { method: 'POST', body: event });
}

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
export async function setApplicationChannel(applicationId: number, channel: ApplicationChannelEnum): Promise<ApplicationCardType> {
  return requestJSON(`/api/applications/${applicationId}`, applicationCardSchema, { method: 'PATCH', body: { channel } });
}

/**
 * One page of the companies the query selects; the query carries the names of the API
 *
 * @param {URLSearchParams} query
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<CompanyListType>}
 */
export async function getCompanies(query: URLSearchParams): Promise<CompanyListType> {
  await connection();

  const search = query.toString();

  return requestJSON(search ? `/api/companies?${search}` : '/api/companies', companyListSchema);
}

/**
 * One company by its key; undefined when no vacancy has it
 *
 * @param {string} companyKey
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<CompanyType | undefined>}
 */
export async function getCompany(companyKey: string): Promise<CompanyType | undefined> {
  await connection();

  try {
    return await requestJSON(`/api/companies/${encodeURIComponent(companyKey)}`, companySchema);
  } catch (error) {
    if (error instanceof APIClientError && error.code === APIErrorCodeEnum.API_NOT_FOUND) {
      return undefined;
    }

    throw error;
  }
}

/**
 * Every source the query selects
 *
 * @param {URLSearchParams} query
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<SourceListType>}
 */
export async function getSources(query: URLSearchParams): Promise<SourceListType> {
  await connection();

  const search = query.toString();

  return requestJSON(search ? `/api/sources?${search}` : '/api/sources', sourceListSchema);
}

/**
 * The company boards the discovery found
 *
 * @param {URLSearchParams} query
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<SourceCandidateListType>}
 */
export async function getSourceCandidates(query: URLSearchParams): Promise<SourceCandidateListType> {
  await connection();

  const search = query.toString();

  return requestJSON(search ? `/api/sources/candidates?${search}` : '/api/sources/candidates', sourceCandidateListSchema);
}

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
export async function addSource(url: string, name?: string): Promise<SourceAddAnswerType> {
  return requestJSON('/api/sources', sourceAddAnswerSchema, {
    method: 'POST',
    body: { url, name },
    timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
  });
}

/**
 * Every uploaded resume version, the latest first
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<ResumeVersionListType>}
 */
export async function getResumes(): Promise<ResumeVersionListType> {
  await connection();

  return requestJSON('/api/resumes', resumeVersionListSchema);
}

/**
 * Names of the profiles
 *
 * @throws {APIClientError} If the API fails or answers in an unknown shape
 *
 * @returns {Promise<ResumeProfilesType>}
 */
export async function getResumeProfiles(): Promise<ResumeProfilesType> {
  await connection();

  return requestJSON('/api/resumes/profiles', resumeProfilesSchema);
}

/**
 * Upload a resume into a profile; the answer comes once the LLM read it and the vacancies are matched again
 *
 * @param {File} file
 * @param {string} profile
 *
 * @throws {APIClientError} If the API refuses the file (`apiCode` says why), fails or answers in an unknown shape
 *
 * @returns {Promise<ResumeUploadAnswerType>}
 */
export async function uploadResume(file: File, profile: string): Promise<ResumeUploadAnswerType> {
  const form = new FormData();

  form.set('profile', profile);
  form.set('file', file, file.name);

  return requestJSON('/api/resumes', resumeUploadAnswerSchema, { method: 'POST', body: form, timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS });
}

/**
 * The PDF of a resume version as the API streams it — its body and headers go to the browser as they are; undefined
 * when the version or its file is not there
 *
 * @param {number} resumeId
 *
 * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT` or `API_ERROR`
 *
 * @returns {Promise<Response | undefined>}
 */
export async function getResumeFile(resumeId: number): Promise<Response | undefined> {
  await connection();

  let response: Response;

  try {
    response = await fetch(new URL(`/api/resumes/${resumeId}/file`, webEnv.WEB_API_URL), {
      cache: 'no-store',
      signal: AbortSignal.timeout(webEnv.WEB_API_TIMEOUT_MS)
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new APIClientError(APIErrorCodeEnum.API_TIMEOUT, 'The API did not send the resume file in time', error);
    }

    throw new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'The API is not reachable for the resume file', error);
  }

  if (response.status === NOT_FOUND) {
    return undefined;
  }

  if (!response.ok) {
    throw new APIClientError(APIErrorCodeEnum.API_ERROR, `The API answered the resume file with ${response.status}`);
  }

  return response;
}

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
export async function decideSourceCandidate(
  sourceCandidateId: number,
  decision: SourceCandidateDecisionEnum
): Promise<SourceCandidateDecisionAnswerType> {
  return requestJSON(`/api/sources/candidates/${sourceCandidateId}/decision`, sourceCandidateDecisionAnswerSchema, {
    method: 'POST',
    body: { decision },
    timeoutMs: webEnv.WEB_API_SLOW_TIMEOUT_MS
  });
}
