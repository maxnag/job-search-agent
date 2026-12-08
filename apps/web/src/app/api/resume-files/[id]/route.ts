import { APIClientError } from '@/server/a-p-i-client.error';
import { resumesAPI } from '@/server/api/resumes.a-p-i';
import { serverLogger } from '@/server/logger';

/**
 * Headers of the answer of the API passed on to the browser — the type, the size and the name to show
 *
 * @type {readonly string[]}
 */
const PASSED_HEADERS: readonly string[] = ['content-type', 'content-length', 'content-disposition'];

/**
 * The PDF of a resume version at `/api/resume-files/<id>`, opened in a tab of its own: the web reads it from the API
 * and streams it on — the browser never talks to the API. Outside `[locale]`, so the language proxy leaves it alone
 *
 * @param {Request} _request
 * @param {RouteContext<'/api/resume-files/[id]'>} context
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<Response>}
 */
export async function GET(_request: Request, context: RouteContext<'/api/resume-files/[id]'>): Promise<Response> {
  const { id } = await context.params;

  if (!/^[1-9]\d*$/.test(id)) {
    return new Response(null, { status: 404 });
  }

  try {
    const file = await resumesAPI.file(+id);

    if (!file) {
      return new Response(null, { status: 404 });
    }

    const headers = new Headers();

    for (const name of PASSED_HEADERS) {
      const value = file.headers.get(name);

      if (value !== null) {
        headers.set(name, value);
      }
    }

    return new Response(file.body, { status: 200, headers });
  } catch (error) {
    if (error instanceof APIClientError) {
      (await serverLogger('ResumeFilesRoute')).warn({ message: 'Resume file not shown', code: error.code, resumeId: id });

      return new Response(null, { status: 502 });
    }

    throw error;
  }
}
