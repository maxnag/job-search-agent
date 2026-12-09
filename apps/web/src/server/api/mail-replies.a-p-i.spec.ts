import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { mailRepliesAPI } from './mail-replies.a-p-i';

vi.mock('next/server', () => ({ connection: vi.fn(async () => Promise.resolve()) }));

/**
 * An answer of `fetch` with a JSON body
 *
 * @param {number} status
 * @param {unknown} body
 *
 * @returns {Response}
 */
function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('mailRepliesAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const LIST_BODY = {
    total: 1,
    mail_replies: [
      {
        job_mail_message_id: 9,
        kind: 'rejected',
        company: 'Northwind',
        position: null,
        summary: 'They went on with others',
        event_date: null,
        sender_domain: 'talent.northwind.example',
        received_at: '2026-11-25T12:00:00.000Z',
        message_id: '<reply-9@example.com>',
        fitting: [{ application_id: 4, vacancy_id: 40, title: 'Data Engineer', company: 'Northwind' }]
      }
    ]
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('reads the replies waiting for the owner in camelCase', async () => {
    fetchMock.mockResolvedValue(answer(200, LIST_BODY));

    await expect(mailRepliesAPI.list()).resolves.toEqual({
      total: 1,
      mailReplies: [
        {
          jobMailMessageId: 9,
          kind: 'rejected',
          company: 'Northwind',
          position: null,
          summary: 'They went on with others',
          eventDate: null,
          senderDomain: 'talent.northwind.example',
          receivedAt: '2026-11-25T12:00:00.000Z',
          messageId: '<reply-9@example.com>',
          fitting: [{ applicationId: 4, vacancyId: 40, title: 'Data Engineer', company: 'Northwind' }]
        }
      ]
    });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/mail-replies'));
  });

  it('refuses a list of an unknown shape', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 1, mail_replies: [{ kind: 'spam' }] }));

    await expect(mailRepliesAPI.list()).rejects.toMatchObject({ code: APIErrorCodeEnum.API_INVALID_ANSWER });
  });

  it('reads the count', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 3 }));

    await expect(mailRepliesAPI.count()).resolves.toEqual({ total: 3 });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('http://127.0.0.1:3000/api/mail-replies/count'));
  });

  it('posts a tie with the vacancy as JSON and answers the replies left', async () => {
    fetchMock.mockResolvedValue(answer(200, { total: 0 }));

    await expect(mailRepliesAPI.bind(9, { vacancy_id: 40 })).resolves.toEqual({ total: 0 });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/mail-replies/9/bind'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ vacancy_id: 40 }));
  });

  it.each([
    ['dismiss', 'dismiss'],
    ['unbind', 'unbind']
  ] as const)('posts %s to its route', async (method, route) => {
    fetchMock.mockResolvedValue(answer(200, { total: 1 }));

    await expect(mailRepliesAPI[method](9)).resolves.toEqual({ total: 1 });
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL(`http://127.0.0.1:3000/api/mail-replies/9/${route}`));
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('answers API_ERROR with the code of the API for a refusal', async () => {
    fetchMock.mockResolvedValue(answer(409, { code: 'VACANCY_NOT_APPLIED' }));

    await expect(mailRepliesAPI.bind(9, { vacancy_id: 41 })).rejects.toMatchObject({
      code: APIErrorCodeEnum.API_ERROR,
      apiCode: 'VACANCY_NOT_APPLIED'
    });
  });
});
