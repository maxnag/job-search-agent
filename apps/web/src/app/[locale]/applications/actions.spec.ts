import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { ApplicationEventErrorEnum } from '@/applications/application-event-error.enum';
import { APIClientError } from '@/server/a-p-i-client.error';
import { APIErrorCodeEnum } from '@/server/a-p-i-error-code.enum';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';

import { TEST_REQUEST_ID } from '../../../../test/server-logger.mock';
import { addEventAction, decideMailReplyAction, setChannelAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/server/api/applications.a-p-i', () => ({ applicationsAPI: { addEvent: vi.fn(), setChannel: vi.fn() } }));
vi.mock('@/server/api/mail-replies.a-p-i', () => ({ mailRepliesAPI: { bind: vi.fn(), dismiss: vi.fn(), unbind: vi.fn() } }));

/**
 * A form with the given fields
 *
 * @param {Record<string, string>} fields
 *
 * @returns {FormData}
 */
function form(fields: Record<string, string>): FormData {
  const data = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }

  return data;
}

describe('applications actions', () => {
  const BEFORE = { errors: {}, saved: 2 };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.mocked(applicationsAPI.addEvent).mockReset();
    vi.mocked(applicationsAPI.setChannel).mockReset();
    vi.mocked(revalidatePath).mockReset();
    vi.mocked(mailRepliesAPI.bind).mockReset();
    vi.mocked(mailRepliesAPI.dismiss).mockReset();
    vi.mocked(mailRepliesAPI.unbind).mockReset();
  });

  describe('addEventAction', () => {
    it('sends the status to the API, counts one more saved and renders the applications and the vacancies anew', async () => {
      await expect(
        addEventAction(BEFORE, form({ application_id: '12', status: 'interview', at: '2026-11-25', note: ' call ' }))
      ).resolves.toEqual({ errors: {}, saved: 3 });
      expect(applicationsAPI.addEvent).toHaveBeenCalledWith(12, {
        status: ApplicationStatusEnum.INTERVIEW,
        at: '2026-11-25',
        note: 'call'
      });
      expect(revalidatePath).toHaveBeenCalledWith('/[locale]/applications', 'layout');
      expect(revalidatePath).toHaveBeenCalledWith('/[locale]/vacancies', 'layout');
    });

    it('checks the form again and sends nothing it would refuse', async () => {
      await expect(addEventAction(BEFORE, form({ application_id: '12', status: 'offer', at: '2026-11-30' }))).resolves.toEqual({
        errors: { at: ApplicationEventErrorEnum.DAY_IN_FUTURE },
        saved: 2
      });
      expect(applicationsAPI.addEvent).not.toHaveBeenCalled();
    });

    it('fails the form for an application that is no number', async () => {
      await expect(addEventAction(BEFORE, form({ application_id: 'x', status: 'offer', at: '2026-11-25' }))).resolves.toEqual({
        errors: { form: ApplicationEventErrorEnum.FAILED },
        saved: 2
      });
    });

    it('says the status was not saved when the API fails', async () => {
      vi.mocked(applicationsAPI.addEvent).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_UNAVAILABLE, 'down'));

      await expect(addEventAction(BEFORE, form({ application_id: '12', status: 'offer', at: '2026-11-25' }))).resolves.toEqual({
        errors: { form: ApplicationEventErrorEnum.FAILED },
        saved: 2,
        requestId: TEST_REQUEST_ID
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('does not swallow an error that is not about the API', async () => {
      vi.mocked(applicationsAPI.addEvent).mockRejectedValue(new RangeError('bug'));

      await expect(addEventAction(BEFORE, form({ application_id: '12', status: 'offer', at: '2026-11-25' }))).rejects.toThrow(RangeError);
    });
  });

  describe('setChannelAction', () => {
    it('sends the channel and answers no failure', async () => {
      await expect(setChannelAction({ failed: true }, form({ application_id: '12', channel: 'email' }))).resolves.toEqual({
        failed: false
      });
      expect(applicationsAPI.setChannel).toHaveBeenCalledWith(12, ApplicationChannelEnum.EMAIL);
      expect(revalidatePath).toHaveBeenCalledWith('/[locale]/applications', 'layout');
    });

    it.each([
      ['an unknown channel', { application_id: '12', channel: 'ats' }],
      ['an application that is no number', { application_id: 'x', channel: 'email' }]
    ])('fails without a request for %s', async (_case, fields) => {
      await expect(setChannelAction({ failed: false }, form(fields))).resolves.toEqual({ failed: true });
      expect(applicationsAPI.setChannel).not.toHaveBeenCalled();
    });

    it('fails with the request id when the API fails', async () => {
      vi.mocked(applicationsAPI.setChannel).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_ERROR, 'boom'));

      await expect(setChannelAction({ failed: false }, form({ application_id: '12', channel: 'email' }))).resolves.toEqual({
        failed: true,
        requestId: TEST_REQUEST_ID
      });
    });

    it('does not swallow an error that is not about the API', async () => {
      vi.mocked(applicationsAPI.setChannel).mockRejectedValue(new RangeError('bug'));

      await expect(setChannelAction({ failed: false }, form({ application_id: '12', channel: 'email' }))).rejects.toThrow(RangeError);
    });
  });

  describe('decideMailReplyAction', () => {
    it('ties a reply to the vacancy and renders the applications and the vacancies anew', async () => {
      await expect(decideMailReplyAction({}, form({ job_mail_message_id: '9', decision: 'bind', vacancy: '40' }))).resolves.toEqual({});
      expect(mailRepliesAPI.bind).toHaveBeenCalledWith(9, { vacancy_id: 40 });
      expect(revalidatePath).toHaveBeenCalledWith('/[locale]/applications', 'layout');
      expect(revalidatePath).toHaveBeenCalledWith('/[locale]/vacancies', 'layout');
    });

    it('ties a reply by the link of the vacancy', async () => {
      await expect(
        decideMailReplyAction({}, form({ job_mail_message_id: '9', decision: 'bind', vacancy: 'https://jobs.board.example/northwind/8' }))
      ).resolves.toEqual({});
      expect(mailRepliesAPI.bind).toHaveBeenCalledWith(9, { url: 'https://jobs.board.example/northwind/8' });
    });

    it('sets a reply aside and unties one', async () => {
      await decideMailReplyAction({}, form({ job_mail_message_id: '9', decision: 'dismiss' }));
      await decideMailReplyAction({}, form({ job_mail_message_id: '8', decision: 'unbind' }));

      expect(mailRepliesAPI.dismiss).toHaveBeenCalledWith(9);
      expect(mailRepliesAPI.unbind).toHaveBeenCalledWith(8);
    });

    it('sends nothing for a tie without a vacancy', async () => {
      await expect(decideMailReplyAction({}, form({ job_mail_message_id: '9', decision: 'bind' }))).resolves.toEqual({
        error: 'vacancyInvalid'
      });
      expect(mailRepliesAPI.bind).not.toHaveBeenCalled();
    });

    it.each([
      ['VACANCY_NOT_APPLIED', 'notApplied'],
      ['MAIL_REPLY_DECIDED', 'decided'],
      [undefined, 'failed']
    ])('turns the refusal %s into %s, with the request id', async (apiCode, error) => {
      vi.mocked(mailRepliesAPI.bind).mockRejectedValue(new APIClientError(APIErrorCodeEnum.API_ERROR, 'refused', undefined, apiCode));

      await expect(decideMailReplyAction({}, form({ job_mail_message_id: '9', decision: 'bind', vacancy: '41' }))).resolves.toEqual({
        error,
        requestId: TEST_REQUEST_ID
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });
});
