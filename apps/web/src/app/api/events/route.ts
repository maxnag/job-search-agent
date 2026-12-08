import { APIClientError } from '@/server/a-p-i-client.error';
import { eventsAPI } from '@/server/api/events.a-p-i';
import { serverLogger } from '@/server/logger';

/**
 * Status of the answer when the API gives no stream; the browser tries again by itself
 *
 * @type {number}
 */
const BAD_GATEWAY = 502;

/**
 * Headers of the stream: never cached, never compressed — compression would hold the events back
 *
 * @type {Readonly<Record<string, string>>}
 */
const STREAM_HEADERS: Readonly<Record<string, string>> = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  'x-accel-buffering': 'no'
};

/**
 * The stream of data changes at `/api/events`: the web reads it from the API and passes it on as it is — the browser
 * never talks to the API. It ends when the browser goes. Outside `[locale]`, so the language proxy leaves it alone
 *
 * @param {Request} request
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<Response>}
 */
export async function GET(request: Request): Promise<Response> {
  try {
    return new Response(await eventsAPI.stream(request.signal), { status: 200, headers: STREAM_HEADERS });
  } catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: BAD_GATEWAY });
    }

    if (error instanceof APIClientError) {
      (await serverLogger('EventsRoute')).warn({ message: 'Event stream not opened', code: error.code });

      return new Response(null, { status: BAD_GATEWAY });
    }

    throw error;
  }
}
