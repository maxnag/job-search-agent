import { EXTENSION_ORIGIN, type IPastedVacancyError } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { serverLogger } from '@/server/logger';
import { currentRequestId } from '@/server/request-id';
import { pastedVacancyRequestSchema } from '@/server/schemas/pasted-vacancy-request.schema';
import { toPastedVacancyAnswer } from '@/vacancies/pasted-vacancy-answer.helper';
import { PastedVacancyErrorEnum } from '@/vacancies/pasted-vacancy-error.enum';

/**
 * Type of the only body the route takes — a form of another site cannot send it
 *
 * @type {RegExp}
 */
const JSON_TYPE = /^application\/json\s*(;|$)/i;

/**
 * Status of the answer to a text the API read and refused
 *
 * @type {number}
 */
const REFUSED = 422;

/**
 * An error answer with its code and the request id the logs know it by
 *
 * @param {string} code
 * @param {number} status
 *
 * @returns {Promise<Response>}
 */
async function errorAnswer(code: string, status: number): Promise<Response> {
  return Response.json({ code, request_id: await currentRequestId() } satisfies IPastedVacancyError, { status });
}

/**
 * Status of the answer to a failure of the API
 *
 * @param {APIClientError} error
 *
 * @returns {number}
 */
function failureStatus(error: APIClientError): number {
  if (error.apiCode !== undefined) {
    return REFUSED;
  }

  return error.code === APIErrorCodeEnum.API_TIMEOUT ? 504 : 502;
}

/**
 * The text of a vacancy page the owner pasted into the browser extension, at `/api/pasted-vacancies`: sent on to the
 * API, answered with the essence of the vacancy and its verdicts. Only the extension may call it — another site open in
 * the browser of the owner cannot write to the database. The proxy gives the request its id
 *
 * @param {Request} request
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<Response>}
 */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get('origin') !== EXTENSION_ORIGIN) {
    return errorAnswer(PastedVacancyErrorEnum.ORIGIN_FORBIDDEN, 403);
  }

  if (!JSON_TYPE.test(request.headers.get('content-type') ?? '')) {
    return errorAnswer(PastedVacancyErrorEnum.REQUEST_INVALID, 415);
  }

  const body = pastedVacancyRequestSchema.safeParse(await request.json().catch(() => undefined));

  if (!body.success) {
    return errorAnswer(PastedVacancyErrorEnum.REQUEST_INVALID, 400);
  }

  try {
    return Response.json(toPastedVacancyAnswer(await vacanciesAPI.addFromText(body.data)));
  } catch (error) {
    if (error instanceof APIClientError) {
      const { code, apiCode } = error;

      (await serverLogger('PastedVacanciesRoute')).warn({ message: 'Pasted vacancy not analysed', code, api_code: apiCode });

      return errorAnswer(apiCode ?? code, failureStatus(error));
    }

    throw error;
  }
}
